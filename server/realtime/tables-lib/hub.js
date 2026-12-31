// Clásicos · EL HUB DE LAS MESAS (docs/CLASICOS.md §5 y §7): mesas, asientos, códigos, conexiones y permisos. No sabe a qué se juega: las reglas
// son del adaptador (games.js) y los turnos y relojes, del motor (engine.js). Modelo: board-lib/hub.js, con las mismas palabras para lo mismo.
//
// Lo que otros módulos usan de él, en ctx.services.tableRooms (con estos nombres; no cambiarlos):
//   rooms · seats                  Map código → mesa · Map identidad ('u7') → { room, member }. Los miran los demás juegos (lib/shared-seats.js)
//   releaseOwn(key)                suelta lo que tenga aquí; si está jugando lanza `already_in_room`
//   releaseUser(userId)            se va a borrar la cuenta: fuera de su mesa, y sin nombre en lo que se esté jugando
//   tableOf(userId)                { code, game } de su partida en marcha, o null (aviso de GET /api/me)
//   closeWaiting()                 se apaga el juego: fuera la cola y las mesas en espera; lo empezado, termina
//   roomInfo(code)                 lo que ve quien escribe el código, o null
//   permissionChanged(userId)      un adulto le ha cambiado el permiso en línea
//   createTable({ game, config, hostKey, byTeacher, reserved })     una mesa en espera, sin nadie. `byTeacher`: la ha repartido el profe (docs/DIBUJA.md §8) · `reserved`: para quién es. No es un lote
//   recover() · serving() · close() · setTimings(patch) · stats()
//
// LAS MESAS DE UN LOTE (`room.batch`: las de un torneo de ajedrez, docs/TORNEO-AJEDREZ.md §7.1 y §7.2). Son mesas de siempre que no abre una persona, sino
// quien lleva el lote. Todo lo de abajo solo se nota en ellas: sin `batch`, este archivo hace lo mismo que antes.
//   batches                        Map lote → { ended(room, { reason, won, moves, bank, gameId }), moved(room), broken(room), tables? }: a quién se avisa. `won`: 'w' | 'b' | 'draw',
//                                  siempre. `tables`: cuántas mesas tiene reservadas ese lote (cuentan como ocupadas aunque aún no existan)
//   startBatch({ batch, game, config: { time, help }, users: [blancas, negras], resume, paused }) → { code }      crea, sienta y empieza, sin sala de espera.
//                                  resume: null | { moves, bank: [ms, ms], acts: [n, n], playedMs, gameId, asked }. Lanza si algo no vale: no deja nada a medias
//   batchPause(code) · batchResume(code) · batchTime(code, ms) · batchEnd(code, 'w'|'b'|'draw')      → true si ha hecho algo
//   batchTake(code) → lo que pide `resume`, y la cierra sin resultado y sin pagar (para otro día o para un reinicio). null si no se está jugando
//   batchPeek(code) → lo mismo, sin cerrarla
//   glance(code) → { b, t, l, c: [ms, ms], k, p }      el tablero en pequeño (§8.3); null si ya no existe
//   batchFits(n)                   ¿caben `n` mesas reservadas más?
// Una mesa de lote: no se encuentra por su código ni tiene mirones, invitaciones, revancha, opciones ni quien mande; se cierra a los 15 s de acabar; no la
// guarda restart.js ni la paga close(); releaseOwn() calla (contesta el torneo, que va delante en GAMES) y no sale en tableOf().
// Los avisos se dan cuando la mesa ya está como tiene que estar y contada a su gente; si quien los recibe falla, se apunta y la mesa sigue.
//
// Una mesa: { code, game, config, hostKey, phase: 'lobby'|'playing'|'finished', members, banned, seq, turnSeq, engine, gameId, … }. `phase` no dice nunca
// 'paused': eso lo sabe el motor y sale en la vista. Una persona de la mesa está sentada (`seat`) o mirando (`seat: null`). Todo vive en memoria: lo
// que se añada a una mesa o a una persona tiene que caber en un JSON o tratarse en restart.js.
import { randomBytes, randomInt } from 'node:crypto';
import { levelFromXp } from '../../../shared/constants.js';
import { ALREADY_ELSEWHERE, CLASSICS_MODE, CLASSIC_GAMES, LEVEL_TOO_LOW, LIMITS, RID, S2C } from '../../../shared/clasicos/online.js';
import { AppError, errors } from '../../lib/errors.js';
import { reaches, setMuted } from '../lib/emotes.js';
import { newCode, releaseElsewhere, sitsElsewhere } from '../lib/shared-seats.js';
import { noteCalm, tableMoment } from './calm.js';
import { BrokenTable, createEngine } from './engine.js';
import { tableError } from './errors.js';
import { EXTRAS, GAMES } from './games.js';
import { createInk } from './ink.js';
import { createInvites } from './invites.js';
import { createQueue } from './queue.js';
import { createRestart } from './restart.js';
import { createTeacher } from './teacher.js';
import { TABLE_TIMINGS, mergeTimings } from './timings.js';
import { createViews, seated, watching } from './views.js';

const DELETED_PLAYER_NAME = 'Jugador eliminado';     // el mismo texto que en las otras salas
const RANDOM_STEPS = 2 ** 40;

/** @param {object} ctx contexto del servidor */
export function createHub(ctx) {
  const envScale = ctx.config?.isProduction ? NaN : Number(process.env.ONLINE_TIME_SCALE);      // acelerar es para los tests: el juego publicado no lo admite
  const hub = {
    ctx, closed: false,
    rnd: () => randomInt(RANDOM_STEPS) / RANDOM_STEPS,       // el azar de una partida de verdad no se puede adivinar
    timings: mergeTimings(TABLE_TIMINGS, envScale > 0 && Number.isFinite(envScale) ? { scale: envScale } : {}),
    /** Los tests añaden aquí el juego de prueba. */
    games: { ...GAMES }, extras: { ...EXTRAS },
    /** @type {Map<string, object>} código → mesa */
    rooms: new Map(),
    /** @type {Map<string, { room: object, member: object }>} identidad ('u7') → sitio */
    seats: new Map(),
    timers: new Set(),
    /** @type {Map<any, { ended?: Function, moved?: Function, broken?: Function, tables?: number }>} lote → a quién se avisa */
    batches: new Map(),
  };
  const online = () => ctx.services.online;            // se carga después que este módulo: hay que mirarlo al usarlo
  const money = () => ctx.services.classics;           // premios, cálculo y reversos (services/classics.js)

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
      try { fn(); } catch (err) { ctx.log.error('Clásicos: fallo en un temporizador:', err); }
    }, Math.max(0, ms));
    timer.unref();
    hub.timers.add(handle);
    room?.timers.add(handle);
    return handle;
  };
  hub.setTimings = (patch) => { hub.timings = mergeTimings(hub.timings, patch); return hub.timings; };

  /** Lo que se está atendiendo ahora: { conn, rid, reply }. El primer mensaje de tipo `reply` a esa conexión lleva su `rid` de vuelta. */
  let asking = null;
  /**
   * Atiende un mensaje del cliente. Con `once`, una petición repetida (el mismo `rid`, tras reconectar) no se vuelve a hacer: se contesta lo que
   * salió entonces —bien, con la mesa de ahora, o mal, con aquel error— (§5.5).
   */
  hub.attend = (conn, msg, { reply, once = false }, fn) => {
    if (hub.closed) throw tableError('server_restarting');
    if (!conn.tables) throw errors.clientOutdated();
    const known = typeof msg.rid === 'string' || typeof msg.rid === 'number', rid = once && typeof msg.rid === 'string' && RID.test(msg.rid) ? msg.rid : null;
    asking = known ? { conn, rid: msg.rid, reply } : null;
    try {
      const past = rid && hub.seats.get(conn.key)?.member.rids.find((r) => r.rid === rid);
      if (past) return again(conn, past);
      try {
        const did = fn(conn, msg), seat = hub.seats.get(conn.key);
        if (rid) remember(conn, { rid, ...(did && { did }) });
        if (!did && asking?.reply === S2C.room && seat) hub.send(conn, hub.views.roomFor(seat.room, seat.member));      // no ha cambiado nada: se contesta igual
        return undefined;
      } catch (err) {
        const { code, message, details } = err instanceof AppError ? err : { code: 'internal' };
        const parked = code === 'not_now' && hub.seats.get(conn.key)?.room.engine?.phase() === 'paused';      // al seguir ya valdrá: que se pueda repetir
        if (rid && code !== 'rate_limited' && !parked) remember(conn, { rid, error: { code, message, details } });
        throw err;
      }
    } finally { asking = null; }
  };
  function remember(conn, entry) {
    const rids = hub.seats.get(conn.key)?.member.rids;
    if (!rids) return;
    rids.push(entry);
    if (rids.length > LIMITS.rids) rids.shift();
  }
  function again(conn, { did, error }) {
    const { room, member } = hub.seats.get(conn.key);
    if (member.conn !== conn) { if (member.conn?.open) throw tableError('not_in_room'); hub.bind(room, member, conn); }
    if (error) throw error.code === 'internal' ? errors.internal() : tableError(error.code, error);
    if (did) { asking.reply = S2C.did; hub.send(conn, { t: S2C.did, ...did }); } else { asking.reply = S2C.room; hub.send(conn, hub.views.roomFor(room, member)); }
  }
  /** Esta petición se contesta con otro tipo de mensaje (una jugada suelta, con `tb_did`). */
  hub.replyWith = (type) => { if (asking) asking.reply = type; };
  hub.send = (conn, msg) => {
    if (!conn) return;
    if (asking?.conn !== conn || asking.reply !== msg.t) { conn.send(msg); return; }
    const { rid } = asking;
    asking = null;
    conn.send({ ...msg, rid });
  };

  /** Manda a cada cual la mesa tal como la ve. `news`: lo que acaba de pasar, solo en el mensaje del cambio (repetirlo repetiría la animación). */
  hub.broadcastRoom = (room, news) => {
    if (room.closed) return;
    const shared = hub.views.sharedOf(room, news);
    for (const member of [...room.members.values()]) if (member.conn) hub.send(member.conn, hub.views.roomFor(room, member, shared));
  };
  /** Ha cambiado algo que no es la partida: quién está, las opciones… */
  hub.changed = (room) => { room.seq += 1; room.activityAt = ctx.now(); };

  /**
   * TODO lo que toca una mesa pasa por aquí: se hace, y si algo ha cambiado se cuenta a todos, se mira si ha acabado y se pone el temporizador.
   * Un juego que falla estropea solo su mesa.
   */
  hub.run = (room, fn) => {
    const before = { seq: room.seq, state: room.engine?.t.state ?? null };
    depth += 1;
    try { return fn(); } catch (err) {
      if (!(err instanceof BrokenTable)) throw err;
      breakRoom(room, err);
      return undefined;
    } finally {
      try { after(room, before); } finally { depth -= 1; if (!depth) flush(); }
    }
  };
  /** Avisos a quien lleva un lote, en orden. Salen cuando ya no se está tocando ninguna mesa. */
  let depth = 0;
  const notices = [];
  function tell(room, what, data) {
    if (!room.batch) return;
    notices.push([room, what, data]);
    if (!depth) flush();
  }
  function flush() {
    while (notices.length) {
      const [room, what, data] = notices.shift();
      try { hub.batches.get(room.batch)?.[what]?.(room, data); } catch (err) { ctx.log.error(`Clásicos: fallo al avisar al lote de la mesa ${room.code} («${what}»):`, err); }
    }
  }
  function after(room, before) {
    if (room.closed) return;
    try {
      const news = room.engine?.takeNews();
      // la calma se cuenta desde que se acaba de ver lo que ha pasado
      if (news) noteCalm(room, hub.extras[room.game]?.calm, seated(room), news.events, before.state, Math.max(ctx.now(), room.engine.t.lockUntil) + hub.timings.calmMs);
      if (room.batch && news?.events.some((event) => event.t === 'move')) tell(room, 'moved');
      if (room.phase === 'playing' && room.engine.over()) finish(room);
      if (!hub.occupied(room) && !(room.byTeacher && room.phase === 'lobby')) { hub.closeRoom(room, 'closed'); return; }      // las que ha abierto el profe esperan a su gente
      if (room.seq !== before.seq) { hub.broadcastRoom(room, news); hub.teacher.changed(room); }
    } catch (err) { breakRoom(room, err); return; }
    schedule(room);
  }
  /** Un solo temporizador por mesa: el de lo primero que venza en la partida. */
  function schedule(room) {
    room.tick?.cancel();
    const at = room.phase === 'playing' ? room.engine.nextAt() : null;
    room.tick = at === null ? null : hub.later(at - ctx.now(), () => hub.run(room, () => { if (room.engine.tick() === 'empty') abandon(room); }), room);
  }
  hub.schedule = schedule;
  /** Lo que alguien hace en la partida: si no vale, la mesa sigue como estaba y se le dice por qué. */
  hub.play = (room, fn) => {
    if (room.phase !== 'playing') throw tableError('not_now');
    try { return hub.run(room, fn); } catch (err) { throw err.table ? tableError(err.code) : err; }
  };

  // ───────── permisos ─────────

  hub.freshUser = (conn) => online().freshUser(conn);
  hub.assertAllowed = (user, kind) => online().assertAllowed(user, kind);
  /** El interruptor de todos y el suyo. Un juego sin dar de alta (el de los tests) solo tiene el de todos. */
  const modesOf = (id) => [CLASSICS_MODE, CLASSIC_GAMES[id]?.mode ?? CLASSICS_MODE];
  hub.gameOn = (id) => modesOf(id).every((mode) => ctx.services.control.isModeOn(mode));
  hub.assertOn = (id) => { for (const mode of modesOf(id)) ctx.services.control.assertMode(mode); };
  /** El adaptador de un juego que esta conexión sepa enseñar. */
  hub.gameFor = (id, conn) => {
    const game = typeof id === 'string' && Object.hasOwn(hub.games, id) ? hub.games[id] : null;
    if (!game?.create) throw tableError('validation', { message: 'Ese juego no existe.', details: { field: 'game' } });
    if (conn.tables < game.client) throw errors.clientOutdated();
    return game;
  };
  hub.gameOf = (room) => hub.games[room.game];
  hub.variantsOf = (id) => (typeof id === 'string' && Object.hasOwn(CLASSIC_GAMES, id) ? CLASSIC_GAMES[id].variants : null) ?? ['classic'];
  /** Lo que un juego decide sobre una mesa (EXTRAS, en games.js). Los que no lo tienen siguen como siempre. */
  const extra = (room, what, ...rest) => hub.extras[room.game]?.[what]?.(hub, room, ...rest);
  hub.extra = extra;
  hub.levelsFor = (room, grade) => hub.extras[room.game]?.levels?.(room.config, grade) ?? null;

  // ───────── mesas ─────────

  /** Una mesa vacía en espera, sin meterla en el hub. */
  hub.blankRoom = ({ code, game, config, hostKey = null, quick = false, batch = null, byTeacher = false, reserved = [], group, sign = null }) => ({
    code, game, config, hostKey, quick, batch, byTeacher, reserved, ...(group && { group, sign }), phase: 'lobby', members: new Map(), nextNumber: 1, banned: new Set(), seq: 0, turnSeq: 0,
    engine: null, gameId: null, variant: null, again: null, hurt: {}, ended: null, activityAt: ctx.now(), closesAt: null, enough: false, timers: new Set(), tick: null, againTimer: null, closeTimer: null, closed: false,
    savedAt: null,                   // solo en las recuperadas tras una actualización, hasta que vuelva alguien (restart.js)
  });
  /** ¿Cabe otra mesa? Con todas ocupadas se cierran antes las acabadas sin nadie. `leaving`: quien va a dejar la suya; si se queda vacía, deja hueco. */
  const closeLeft = () => { for (const room of [...hub.rooms.values()]) if (room.phase === 'finished' && ![...room.members.values()].some((m) => m.connected)) hub.closeRoom(room, 'idle'); };
  function assertSpace(leaving = null) {
    if (hub.batches.size) { assertSpaceWithBatches(leaving); return; }
    if (hub.rooms.size >= LIMITS.tables) closeLeft();
    const own = leaving && hub.seats.get(leaving);
    if (hub.rooms.size - (own && !hub.occupied(own.room, own.member) ? 1 : 0) >= LIMITS.tables) throw tableError('tables_full');
  }
  /** Con lotes: lo que tiene reservado cada uno cuenta como ocupado, exista ya la mesa o no. */
  function taken() {
    const live = new Map();
    let n = 0;
    for (const room of hub.rooms.values()) { if (room.batch !== null && hub.batches.has(room.batch)) live.set(room.batch, (live.get(room.batch) ?? 0) + 1); else n += 1; }
    for (const [id, { tables = 0 }] of hub.batches) n += Math.max(Number.isInteger(tables) && tables > 0 ? tables : 0, live.get(id) ?? 0);
    return n;
  }
  function assertSpaceWithBatches(leaving) {
    if (taken() >= LIMITS.tables) closeLeft();
    const own = leaving && hub.seats.get(leaving);
    if (taken() - (own && !own.room.batch && !hub.occupied(own.room, own.member) ? 1 : 0) >= LIMITS.tables) throw tableError('tables_full');
  }
  /** ¿Caben `n` mesas reservadas más? Para quien va a abrir un lote. */
  hub.batchFits = (n) => taken() + Math.max(0, n) <= LIMITS.tables;
  /** ¿Caben `n` mesas de golpe? Se mira antes de abrir la primera: un reparto se hace entero o no se hace. */
  hub.assertFits = (n) => { if (!hub.batchFits(n)) closeLeft(); if (!hub.batchFits(n)) throw tableError('tables_full'); };
  hub.createTable = ({ game, config, hostKey = null, quick = false, byTeacher = false, reserved = [], group, sign }) => {
    assertSpace();
    const room = hub.blankRoom({ code: newCode(ctx), game, config, hostKey, quick, byTeacher, reserved, group, sign });
    hub.rooms.set(room.code, room);
    return room;
  };
  /** Las opciones de una mesa con un parche encima. Lanza `validation` si algo no vale. */
  hub.configWith = (game, base, patch = {}) => {
    const { config, problem } = game.config.merge(base, patch ?? {});
    if (problem) throw errors.validation(problem.message, { field: problem.field });
    return config;
  };

  const people = (room) => [...room.members.values()].filter((m) => !m.left);
  /** ¿Queda alguien por quien tenerla abierta, sin contar a `except`? Solo con gente mirando, no. */
  hub.occupied = (room, except = null) => seated(room).some((m) => !m.left && m !== except) || (room.phase === 'finished' && people(room).some((m) => m.wants && m !== except));
  /** Lo de su cuenta que se enseña en la mesa. Los reversos y los marcos se ganan: se mira otra vez al empezar cada partida. */
  function profileOf(user) {
    return { name: user.username, avatar: user.equipped.avatar, frame: user.equipped.frame, guide: user.equipped.guide, back: money()?.backOf(user.id) ?? 'galaxia', level: levelFromXp(user.xp).level, grade: user.grade };
  }
  /** Su nivel: el que eligió la última vez en este curso o, si no, su curso. */
  const levelOf = (user) => { const base = money()?.trackOf(user.id, user.grade)?.base; return Number.isInteger(base) ? base : user.grade; };

  function addMember(room, user, key, { sits }) {
    const number = room.nextNumber++, member = {
      id: `p${number}`, number, key, userId: user.id, ...profileOf(user), base: levelOf(user), seat: sits ? seated(room).length : null, wants: false,
      conn: null, connected: false, graceTimer: null, left: false, again: null, wins: 0, rids: [], muted: ctx.services.emotes.hiddenFrom(key), prize: null,
    };
    room.members.set(member.id, member);
    hub.seats.set(key, { room, member });
    hub.changed(room);
    return member;
  }

  hub.seatOfKey = (key) => hub.seats.get(key) ?? null;
  hub.sitsElsewhere = (key) => sitsElsewhere(ctx, key, 'tableRooms');
  /** Sitio que controla ESTA conexión, sentada o mirando. Lanza si no tiene. */
  hub.memberOf = (conn) => {
    const seat = hub.seats.get(conn.key);
    if (!seat || seat.member.conn !== conn) throw tableError('not_in_room');
    return seat;
  };
  /** Lo mismo, y sentada. */
  hub.seatOf = (conn) => {
    const seat = hub.memberOf(conn);
    if (seat.member.seat === null) throw tableError('not_now', { message: 'Estás mirando: en la próxima partida te puedes sentar.' });
    return seat;
  };
  hub.hostSeatOf = (conn) => {
    const seat = hub.memberOf(conn);
    if (seat.room.hostKey !== conn.key) throw tableError('not_host');
    return seat;
  };

  const inGame = (room, member) => room.phase === 'playing' && member.seat !== null && !member.left;
  const hostOf = (room) => seated(room).find((m) => m.key === room.hostKey && !m.left) ?? null;
  /** El mando es de quien esté: si quien lo tiene se ha ido o se le ha caído internet, pasa a quien lleve más tiempo sentado y esté conectado. */
  function fixHost(room) {
    if (room.batch) return;                    // en una mesa de lote no manda nadie de la mesa
    const host = hostOf(room);
    if (host?.connected) return;
    const next = seated(room).filter((m) => !m.left && m.connected).sort((a, b) => a.number - b.number)[0] ?? (host ? null : seated(room).find((m) => !m.left));
    if (next) room.hostKey = next.key;
  }

  /** Enlaza una conexión a su sitio. Si lo tenía otra pestaña u otro ordenador, allí se deja de jugar. */
  hub.bind = (room, member, conn) => hub.run(room, () => {
    const previous = member.conn;
    if (previous && previous !== conn) previous.send({ t: S2C.left, code: room.code, reason: 'elsewhere' });
    member.graceTimer?.cancel();
    Object.assign(member, { graceTimer: null, conn, connected: true, there: false });
    room.savedAt = null;
    fixHost(room);
    hub.changed(room);
    if (inGame(room, member)) room.engine.back(member.seat);
    if (room.phase === 'finished') voted(room);
  });

  /** Suelta lo que tenga AQUÍ esa identidad (cola y mesa). Lanza si está jugando; mirar no es jugar. Lo llaman también los demás juegos. */
  hub.releaseOwn = (key, { except = null, keepQueue = false } = {}) => {
    const seat = hub.seats.get(key);
    // está en un torneo: lo dice el torneo, que va delante (§7.2), y aquí no se suelta nada. Si ya no tiene sitio en él y la partida ha acabado, la deja como
    // cualquier otra: si no, quedaría sentado en dos mesas y le llegaría el final de la vieja mientras juega a otra cosa
    if (seat?.room.batch && (inGame(seat.room, seat.member) || ctx.services.chessTournaments?.seats.has(key))) { if (!keepQueue) hub.queue.leave(key); return; }
    if (seat && seat.room !== except) {
      if (inGame(seat.room, seat.member)) {
        // Una pestaña de una versión anterior no sabría adónde ir: solo se le dice dónde está si todas las suyas conocen las mesas (§15)
        const knows = ctx.gateway.connectionsOfKey(key).every((conn) => conn.tables);
        throw tableError('already_in_room', knows ? { details: { code: seat.room.code, game: CLASSICS_MODE } } : { message: ALREADY_ELSEWHERE });
      }
      hub.leave(seat.room, seat.member, 'left');
    }
    if (!keepQueue) hub.queue.leave(key);
  };
  /** Antes de sentarse: suelta lo que tenga aquí y en los demás juegos. */
  hub.releaseSeat = (key, opts) => {
    hub.releaseOwn(key, opts);
    releaseElsewhere(ctx, key, 'tableRooms');
  };

  // ───────── entrar y salir ─────────

  hub.createRoom = (conn, gameId, patch, asked = {}) => {
    const game = hub.gameFor(gameId, conn), user = hub.freshUser(conn);
    hub.assertAllowed(user, 'room');
    hub.assertOn(gameId);
    const own = hub.extras[gameId]?.open?.(hub, user, asked) ?? {};      // de qué clase es, si ese juego lo pide
    const config = hub.configWith(game, game.config.defaults(), patch);
    hub.extras[gameId]?.check?.(hub, own, config, { by: user.id });
    const there = hub.extras[gameId]?.meet && [...hub.rooms.values()].find((room) => room.phase === 'lobby' && room.game === gameId && !room.quick && !room.banned.has(conn.key) && spaceIn(room) > 0
      && seated(room).some((m) => m.connected && m.userId !== user.id && hub.extras[gameId].meet(ctx, { user: user.id, other: m.userId, config, theirs: room.config })));
    if (there) return hub.joinRoom(conn, there.code).room;      // la otra persona ya la ha abierto para lo mismo: a su sala, no a otra
    assertSpace(conn.key);                     // antes de soltar nada: si no cabe otra, se queda donde estaba
    hub.releaseSeat(conn.key);
    const room = hub.createTable({ game: gameId, config, hostKey: conn.key, ...own });
    hub.bind(room, addMember(room, user, conn.key, { sits: true }), conn);
    return room;
  };

  const spaceIn = (room) => hub.gameOf(room).seats.max(room.config) - seated(room).filter((m) => !m.left).length;
  const spaceToWatch = (room) => LIMITS.watchers - watching(room).length;
  /**
   * Entra por el código. Quien ya tenía sitio lo recupera. Con la partida en marcha se queda mirando, y con ganas de jugar la siguiente (`wants`).
   * @param {{ watch?: boolean }} [how]  watch: solo quiere mirar
   */
  hub.joinRoom = (conn, code, { watch = false } = {}) => {
    const room = hub.rooms.get(code), mine = room && people(room).find((m) => m.key === conn.key);
    if (!room || ((room.quick || room.batch) && !mine)) throw tableError('room_not_found');
    if (room.batch && !conn.chessTournament) throw errors.clientOutdated();      // una pestaña anterior no sabe qué es una mesa de torneo (§11)
    if (room.batch) {                          // su mesa del torneo: vuelve a su sitio, sin soltar nada (el torneo diría que ya está en una sala)
      const own = hub.gameFor(room.game, conn);
      if (mine.conn === conn) hub.send(conn, hub.views.roomFor(room, mine)); else hub.bind(room, mine, conn);
      return { room, game: own };
    }
    const game = hub.gameFor(room.game, conn), user = hub.freshUser(conn);
    hub.assertAllowed(user, 'room');
    extra(room, 'gate', user);
    let sits = !watch && room.phase === 'lobby';
    if (!mine || (mine.seat === null && sits)) {
      if (room.banned.has(conn.key)) throw tableError('banned');
      hub.assertOn(room.game);
      if (room.phase === 'playing' && !room.config.watch) throw tableError('game_in_progress');
      if (watch && !room.config.watch) throw tableError('game_in_progress', { message: 'En esta sala no se puede mirar.' });
      if (sits && spaceIn(room) <= 0) throw tableError('room_full');
      if (!sits && !mine && spaceToWatch(room) <= 0) throw tableError('room_full', { message: 'Ya no cabe nadie más mirando.' });
    }
    hub.releaseSeat(conn.key, { except: room });
    let member = mine;
    if (!mine) {
      const back = [...room.members.values()].find((m) => m.key === conn.key);        // se fue a mitad: su ficha se queda en la partida y ahora mira
      if (back) back.key = null;
      member = addMember(room, user, conn.key, { sits });
    } else if (mine.seat === null && sits) { mine.seat = seated(room).length; hub.changed(room); }
    if (member.seat === null) member.wants = !watch;
    hub.bind(room, member, conn);
    return { room, game };
  };

  /** Ya no es de la clase de esa mesa (se mira al volver, por si ha cambiado mientras no estaba): fuera, y se le dice. */
  function outside({ room, member }, conn = null) {
    try { extra(room, 'gate', { id: member.userId }, 'back'); return false; } catch { /* no es de ella */ }
    hub.leave(room, member, 'class');
    conn?.send({ t: S2C.left, code: room.code, reason: 'class' });      // acaba de llegar: aún no era la conexión de ese sitio
    return true;
  }
  /** El profe ha cambiado cuándo se juega en esa clase: fuera las salas que esperan y ya no podrían empezar. Lo empezado, termina. */
  hub.classPlay = (group) => { for (const room of [...hub.rooms.values()]) if (room.group === group && room.phase === 'lobby') { try { extra(room, 'start'); } catch { hub.closeRoom(room, 'mode_off'); } } };
  /** Ha cambiado quién está en una clase, o ya no existe: fuera de sus mesas quien no sea de ella. Sin decir cuál (se ha borrado la cuenta de un profe), se miran todas. */
  hub.groupChanged = (group = null) => {
    for (const room of [...hub.rooms.values()]) {
      if (!room.group || (group !== null && room.group !== group)) continue;
      for (const member of people(room)) if (member.userId !== null) outside({ room, member });
      if (room.closed) continue;
      room.reserved = room.reserved.filter((id) => { try { extra(room, 'gate', { id }, 'back'); return true; } catch { return false; } });
      if (!hub.occupied(room) && !room.reserved.length) hub.closeRoom(room, 'closed');      // no espera ya a nadie
    }
  };
  /** Vuelve a enlazar la conexión con el sitio que ya tenía (reconexión, u otra pestaña). */
  hub.resume = (conn, code = null) => {
    const seat = hub.seats.get(conn.key);
    if (!seat || (code && seat.room.code !== code)) throw tableError('not_in_room');
    if (seat.room.batch && !conn.chessTournament) throw errors.clientOutdated();
    hub.gameFor(seat.room.game, conn);            // una pestaña anterior no sabría pintarla
    if (outside(seat, conn)) throw tableError('not_in_room');
    if (seat.member.conn === conn) hub.send(conn, hub.views.roomFor(seat.room, seat.member)); else hub.bind(seat.room, seat.member, conn);
  };

  /** En la espera los sitios van seguidos; empezada la partida, ya no se mueven. */
  const closeRanks = (room) => { if (room.phase === 'lobby') seated(room).forEach((m, i) => { m.seat = i; }); };

  /**
   * Deja la mesa. A mitad cobra en el acto lo que lleva hecho, y su ficha se queda marcada (`left`) para tener su nombre hasta el final.
   * @param {'left'|'kicked'|'timeout'|'not_allowed'|'mode_off'|'no_watch'} reason
   */
  hub.leave = (room, member, reason = 'left') => {
    if (room.closed || member.left) return;
    hub.run(room, () => {
      const { conn } = member, playing = inGame(room, member);
      member.graceTimer?.cancel();
      if (playing) pay(room, [member], { reason: 'left', winners: [], leaving: true });
      Object.assign(member, { graceTimer: null, conn: null, connected: false, left: true, again: null, wants: false });
      hub.send(conn, { t: S2C.left, code: room.code, reason });
      if (hub.seats.get(member.key)?.room === room) hub.seats.delete(member.key);
      if (reason === 'left' && room.phase !== 'lobby') room.reserved = room.reserved.filter((id) => id !== member.userId);      // se ha ido porque ha querido: el profe le ve sin mesa, y le puede volver a poner
      if (playing) quiet(room, member);
      if (room.phase === 'lobby' || member.seat === null) room.members.delete(member.id);
      closeRanks(room);
      fixHost(room);
      hub.changed(room);
      if (playing) room.engine.leave(member.seat);
      if (room.phase === 'finished') voted(room);
    });
  };
  /** Ya no está jugando a esto. */
  const quiet = (room, member) => ctx.services.presence?.donePlaying(member.userId, room.code);

  const notPlaying = (room) => { if (room.phase === 'playing') throw tableError('wrong_phase'); };
  /** En las mesas que reparte el profe, ni se echa a nadie, ni se cambian las opciones, ni se empieza sin él: que nadie se quede fuera por llegar el último. */
  const notTeachers = (room, by, message = 'Eso lo decide tu profe.') => { if (room.byTeacher && !extra(room, 'boss', by)) throw tableError('not_host', { message }); };
  /** Para cuántas personas tiene que valer: en los que se juegan de varias maneras, las que están; a quien se le ha ido la conexión se le guarda el sitio y, si no cabe, mira y entra en la siguiente. */
  const countFor = (room) => { const list = seated(room).filter((m) => !m.left); return hub.gameOf(room).fits ? list.filter((m) => m.connected).length : list.length; };
  hub.kick = (room, id, by = null) => {
    notPlaying(room);
    notTeachers(room, by);
    const target = room.members.get(id);
    if (!target || target.left) throw errors.notFound('Esa persona ya no está en la sala.');
    if (target.key === room.hostKey) throw errors.validation('No puedes sacarte a ti.', { field: 'id' });
    room.banned.add(target.key);
    hub.leave(room, target, 'kicked');
  };
  hub.configure = (room, patch, by = null) => {
    notPlaying(room);
    notTeachers(room, by);
    const game = hub.gameOf(room), config = hub.configWith(game, room.config, patch), max = game.seats.max(config);
    hub.extras[room.game]?.check?.(hub, room, config, { by, before: room.config });
    if (room.phase === 'lobby' && countFor(room) > max) throw errors.validation(`Así se juega hasta ${max} personas, y sois ${countFor(room)}.`, { field: Object.keys(patch ?? {})[0] ?? 'config' });
    hub.run(room, () => {
      // con el final a la vista: quien ya había dicho «¡Otra!» lo dijo de lo que había. Que lo vuelva a decir
      if (room.phase === 'finished' && JSON.stringify(config) !== JSON.stringify(room.config)) for (const m of seated(room)) if (m.key !== room.hostKey) m.again = null;
      room.config = config;
      if (room.phase === 'finished') voted(room);
      hub.changed(room);
      // ya no se puede mirar: fuera quien solo miraba. Quien espera sitio para la siguiente, se queda
      if (config.watch === false) for (const member of watching(room)) if (!member.wants) hub.leave(room, member, 'no_watch');
    });
  };
  /** «Mi nivel»: de un curso menos que el suyo hasta 6.º. A los demás no se les dice nada. */
  hub.setLevel = (room, member, level) => {
    notPlaying(room);
    const levels = hub.levelsFor(room, ctx.services.users.getById(member.userId)?.grade);
    if (!levels || member.seat === null) throw tableError('not_now');
    if (!levels.includes(level)) throw errors.validation(LEVEL_TOO_LOW, { field: 'level' });
    member.base = level;
    room.activityAt = ctx.now();
    hub.send(member.conn, hub.views.roomFor(room, member));
  };
  hub.mute = (member, room, id, on) => {
    const target = room.members.get(id);
    if (!target?.key || target === member) throw errors.validation('Esa persona no está en la sala.', { field: 'id' });
    setMuted(ctx, member, target, on);
  };
  /** El momento de quien está sentado, para los emotes. Lo que el juego no deje mandar (`mute`, en sus extras) va en `solo`. */
  hub.emoteMoment = (room, member) => {
    const { solo } = extra(room, 'mute', member) ?? {};
    return { ...tableMoment(room, hub.extras[room.game]?.calm, seated(room).filter((m) => !m.left), member, ctx.now()), ...(solo && { solo }) };
  };
  hub.whyNotEmote = (room, member) => extra(room, 'mute', member)?.why;
  hub.emote = (room, member, what) => {
    for (const other of people(room)) if (other.conn && reaches(ctx, other, member, room.members.get(what.with))) hub.send(other.conn, { t: S2C.emote, from: member.id, ...what });
  };

  /** Cierra una mesa: avisa a quien quede, suelta los sitios y cancela sus temporizadores. */
  hub.closeRoom = (room, reason) => {
    if (room.closed) return;
    room.closed = true;
    for (const handle of [...room.timers]) handle.cancel();
    for (const member of people(room)) {
      hub.send(member.conn, { t: S2C.left, code: room.code, reason });
      member.conn = null;
      if (hub.seats.get(member.key)?.room === room) hub.seats.delete(member.key);
      if (inGame(room, member)) quiet(room, member);
    }
    hub.rooms.delete(room.code);
    hub.teacher.gone(room);
  };

  // ───────── una partida ─────────

  const hooks = (room) => ({ batch: Boolean(room.batch), count: room, rnd: hub.rnd, now: () => ctx.now(), times: () => hub.timings, notes: (list) => writeNotes(room, list) });
  /** Un motor recién repartido o, con `saved`, el que se guardó al apagar. */
  hub.engineFor = (room, opts) => createEngine(hub.gameOf(room), { ...hooks(room), ...opts });

  /** Empieza a jugar esta gente, en este orden. `starter`: el asiento que empieza, o null al azar. `waits`: quienes no caben y entran en la siguiente. `resume`: solo en las de un lote, la partida que se sigue. */
  hub.startWith = (room, players, starter = null, last = null, waits = [], resume = null) => {
    const { step, seat: seatFor } = hub.extras[room.game] ?? {}, users = new Map(players.map((m) => [m, ctx.services.users.getById(m.userId)])), month = new Date(ctx.now()).getMonth() + 1;
    const seats = players.map((m) => {
      const user = users.get(m), track = money()?.trackOf(user.id, user.grade) ?? null;
      return { base: m.base, track: track?.base === m.base ? track : null, step: step?.(month), again: money()?.againOf(user.id) ?? [], ...seatFor?.(hub, room, m) };
    });
    const before = { seq: room.seq, turnSeq: room.turnSeq };
    let engine;
    try { engine = hub.engineFor(room, { config: extra(room, 'timed') ?? room.config, seats, starter, before: last, given: extra(room, 'given') ?? null, resume }); } catch (err) { Object.assign(room, before); throw err instanceof BrokenTable ? err.cause : err; }
    hub.run(room, () => {
      room.againTimer?.cancel();
      room.closeTimer?.cancel();
      for (const member of [...room.members.values()]) {
        if (member.left) { room.members.delete(member.id); continue; }
        const seat = players.indexOf(member);
        Object.assign(member, { seat: seat < 0 ? null : seat, again: null, wants: seat < 0 && waits.includes(member), prize: null }, seat >= 0 && profileOf(users.get(member)));
        if (seat < 0) continue;
        member.graceTimer?.cancel();
        member.graceTimer = null;
        ctx.services.presence?.setPlaying(member.userId, { mode: CLASSICS_MODE, code: room.code });
      }
      Object.assign(room, { engine, phase: 'playing', gameId: resume?.gameId ?? randomBytes(12).toString('hex'), variant: hub.gameOf(room).variantOf(room.config), again: null, againTimer: null, closeTimer: null, closesAt: null, enough: false, hurt: {}, ended: null });
      fixHost(room);
      hub.changed(room);
      for (const member of seated(room)) if (!member.connected) engine.drop(member.seat);
      hub.teacher.dealt(room);
    });
  };
  /** ¿Se puede empezar, u otra, tal y como lo tiene puesto ahora el profe? */
  const assertOpen = (room) => { hub.assertOn(room.game); extra(room, 'start'); };
  hub.start = (room, by = null) => {
    notTeachers(room, by, 'Empieza tu profe.');
    assertOpen(room);
    if (room.phase === 'playing') throw tableError('wrong_phase');
    if (room.phase === 'finished') { rematch(room); return; }
    const all = seated(room), game = hub.gameOf(room), here = all.filter((m) => m.connected).length, no = game.fits ? game.fits(room.config, here) : here < game.seats.min ? {} : null;
    if (no) throw tableError('not_enough_players', no.message ? { message: no.message, details: { field: no.field, patch: no.patch, button: no.button } } : {});
    const fit = all.length <= game.seats.max(room.config);      // si no caben todos, juegan los que están
    hub.startWith(room, fit ? all : all.filter((m) => m.connected), null, null, fit ? [] : all.filter((m) => !m.connected));
  };

  // ───────── la revancha ─────────

  const wantsAgain = (m) => Boolean(m.seat === null ? m.wants : m.again);
  /**
   * Quienes quieren otra y están: primero quien ya estaba sentado, en su orden; luego, si cabe, quien miraba. Mientras quede alguien de la partida,
   * hace falta el sí de una de esas personas: que quienes miraban no les quiten la mesa mientras ven el final.
   */
  function willing(room) {
    const here = people(room).filter((m) => m.connected), played = here.filter((m) => m.seat !== null), game = hub.gameOf(room);
    let yes = here.filter(wantsAgain);
    if (played.length && !played.some(wantsAgain)) return [];
    // en los de equipos (`stay`), con dos que digan que sí va toda la mesa: quien mira la galería no se queda fuera por no haber tocado nada. Si no quiere, lo dice o sale
    if (game.stay && yes.length >= game.seats.min) yes = here.filter((m) => (m.seat === null ? m.wants : m.again !== false));
    const list = [...yes.filter((m) => m.seat !== null).sort((a, b) => a.seat - b.seat), ...yes.filter((m) => m.seat === null)];
    // en las que reparte el profe, a quien mira lo ha puesto él: si así no caben, se juega de la manera en que sí
    return list.slice(0, game.seats.max((room.byTeacher && game.rematch?.(room.config, list.length)) || room.config));
  }
  /** Ha cambiado quién quiere otra: con dos, corren los segundos; si dejan de serlo, se paran. Si ya han dicho que sí todos los que están, corren menos. */
  function voted(room) {
    if (room.batch) return;                    // sin revancha: la siguiente la pone el torneo
    const enough = !room.enough && willing(room).length >= hub.gameOf(room).seats.min, { stay } = hub.gameOf(room), all = enough && seated(room).every((m) => m.left || !m.connected || (stay ? m.again !== null : m.again)), { againAllMs, againMs, againStayMs } = hub.timings, ms = all ? Math.min(againAllMs, againMs) : stay ? againStayMs : againMs;
    if (enough === Boolean(room.again) && !(all && room.again.endsAt > ctx.now() + ms)) return;
    room.againTimer?.cancel();
    Object.assign(room, enough ? { again: { endsAt: ctx.now() + ms, ms }, againTimer: hub.later(ms, () => { room.again = null; try { assertOpen(room); } catch { hub.closeRoom(room, 'mode_off'); return; } rematch(room); }, room) } : { again: null, againTimer: null });
  }
  hub.wantAgain = (room, member, yes) => {
    if (room.phase !== 'finished') throw tableError('wrong_phase', { message: 'Eso se elige al acabar la partida.' });
    if (room.batch) throw tableError('not_now');
    if (yes && room.enough) throw tableError('not_now', { message: '¡Hasta aquí por hoy! Mirad los dibujos.' });
    if (yes) assertOpen(room);
    hub.run(room, () => {
      if (member.seat === null) member.wants = yes; else member.again = yes;
      voted(room);
      hub.changed(room);
    });
  };
  /** «Hasta aquí» (el profe va cerrando), o al revés: que puedan jugar otra. Mientras se juega, vale para cuando acaben. */
  hub.enough = (room, on) => { if (room.enough !== on) hub.run(room, () => { room.enough = on; if (room.phase === 'finished') voted(room); hub.changed(room); }); };
  function rematch(room) {
    const players = willing(room), { state, n } = room.engine.t, game = hub.gameOf(room);
    if (players.length < game.seats.min) throw tableError('not_enough_players');
    // a quien le tocaría empezar; si no juega esta, a quien le siga
    const first = game.nextStarter?.(state) ?? null, order = first === null ? [] : Array.from({ length: n }, (_, i) => players.findIndex((m) => m.seat === (first + i) % n));
    // en los de dos, quien llega nuevo ocupa el hueco de quien falta: así quien se queda también cambia de color
    const fresh = game.seats.max(room.config) === 2 && !(order[0] >= 0) ? players.findIndex((m) => m.seat === null) : -1;
    room.config = game.rematch?.(room.config, players.length) ?? room.config;
    hub.startWith(room, players, fresh >= 0 ? fresh : order.find((i) => i >= 0) ?? null, state);
  }

  // ───────── el final y lo que se apunta ─────────

  /** Lo que devuelve el adaptador para apuntar en la base. Si falla la base, la partida sigue. @returns {object|undefined} lo que hay que contar a quien ha contestado */
  function writeNotes(room, list) {
    let extra;
    for (const { t, seat, ...data } of list) {
      const member = seated(room).find((m) => m.seat === seat);
      if (!member?.userId || !money()) continue;
      try {
        if (t === 'calc') money().noteCalc(member.userId, data);
        else if (t === 'track') money().saveTrack(member.userId, data.track);
        else if (t === 'side') extra = { xp: money().noteSide(member.userId, data.ok)?.xp ?? 0 };
        else if (t === 'secret') extra = { xp: money().noteSecret?.(member.userId)?.xp ?? 0 };
      } catch (err) { ctx.log.error(`Clásicos: no se ha podido apuntar «${t}»:`, err); }
    }
    return extra;
  }
  /**
   * Paga la partida a `members`. Se mandan todos los que han jugado —hace falta para saber quién ha jugado de verdad—, menos al irse alguien a
   * mitad, que va solo: services/classics.js no paga dos veces a la misma persona la misma partida. `table`: con quién jugaba, siempre entera.
   */
  function pay(room, members, { reason, winners, leaving = false }) {
    const all = (leaving ? members : seated(room)).filter((m) => m.userId !== null);
    if (!money() || !all.length) return;
    try {
      const paid = money().settle({
        gameId: room.gameId, game: room.game, variant: room.variant, endedAt: ctx.now(), durationMs: room.engine.playedMs(), reason, winners,
        people: all.map((m) => ({ userId: m.userId, seat: m.seat, left: leaving || m.left, ...hub.views.summaryOf(room, m.seat) })),
        table: seated(room).filter((m) => m.userId !== null).map((m) => ({ userId: m.userId, acts: hub.views.summaryOf(room, m.seat).acts ?? 0 })),
      });
      for (const member of members) if (paid?.has(member.userId)) member.prize = paid.get(member.userId);
      if (!leaving) extra(room, 'ended');
    } catch (err) { ctx.log.error(`Clásicos: no se ha podido pagar la partida de la mesa ${room.code}:`, err); }
  }
  function finish(room) {
    const end = room.engine.over(), here = seated(room).filter((m) => !m.left), { finishedMs, quickFinishedMs } = hub.timings;
    pay(room, here, end);
    for (const member of here) { if (end.winners.includes(member.seat)) member.wins += 1; quiet(room, member); }
    room.phase = 'finished';
    if (extra(room, 'late')) room.enough = true;
    linger(room, room.batch ? hub.timings.batchFinishedMs : room.quick ? quickFinishedMs : finishedMs);
    for (const member of people(room)) if (!member.connected && !member.graceTimer) hub.waitBack(room, member);
    if (room.batch) tell(room, 'ended', { reason: end.reason, won: lotOf(room).won(room.engine.t.state, end.winners), moves: lotOf(room).kept(room.engine.t.state).moves, bank: room.engine.snapshot().bank, gameId: room.gameId });
  }
  function linger(room, ms) {
    room.closeTimer?.cancel();
    room.closesAt = ctx.now() + ms;
    room.closeTimer = hub.later(ms, () => hub.closeRoom(room, room.batch ? 'left' : 'idle'), room);      // la de un lote, sin decir nada: lo que viene lo cuenta el torneo
  }
  hub.linger = linger;
  /** Hace rato que no hay nadie: se paga lo hecho y se cierra, para que no ocupe sitio ni les impida jugar a otra cosa. */
  function abandon(room) {
    pay(room, seated(room).filter((m) => !m.left), { reason: 'alone', winners: [] });
    hub.closeRoom(room, 'timeout');
  }
  hub.abandon = abandon;
  function breakRoom(room, err) {
    ctx.log.error(`Clásicos: se cierra la mesa ${room.code} (${room.game}), estropeada. Sus últimos cambios: ${JSON.stringify(room.engine?.t.trace ?? [])}`, err.cause ?? err);
    if (room.phase === 'playing') pay(room, seated(room).filter((m) => !m.left), { reason: 'broken', winners: [] });
    const playing = room.phase === 'playing';
    hub.closeRoom(room, 'broken');
    if (playing) tell(room, 'broken');
  }

  // ───────── conexiones ─────────

  /** Sin partida (o mirando) se le guarda el sitio un rato. En plena partida no hace falta: lo lleva el motor. */
  hub.waitBack = (room, member, ms = hub.timings.lobbySeatMs) => {
    member.graceTimer?.cancel();
    member.graceTimer = hub.later(ms, () => { member.graceTimer = null; hub.leave(room, member, 'timeout'); }, room);
  };
  hub.disconnected = (conn) => {
    if (hub.closed) return;
    hub.teacher.drop(conn);
    hub.queue.dropConnection(conn);
    const seat = hub.seats.get(conn.key);
    if (!seat || seat.member.conn !== conn) return;
    const { room, member } = seat;
    hub.run(room, () => {
      const host = room.hostKey;
      Object.assign(member, { conn: null, connected: false });
      fixHost(room);
      if (inGame(room, member)) { room.engine.drop(member.seat); if (room.hostKey !== host) hub.changed(room); return; }      // los demás lo ven a los 6 s
      hub.waitBack(room, member);
      if (room.phase === 'finished') voted(room);
      hub.changed(room);
    });
  };
  /** Conexión nueva: si tenía un sitio sin nadie, lo recupera sola. Sin nada que contar, no se manda nada. */
  hub.connected = (conn) => {
    if (hub.closed || conn.userId === null || !conn.tables) return;
    hub.restart.tellLost(conn);
    hub.queue.rejoin(conn);
    const seat = hub.seats.get(conn.key);
    if (seat && !(seat.room.batch && !conn.chessTournament) && !seat.member.conn?.open && conn.tables >= (hub.gameOf(seat.room).client ?? 1) && !outside(seat, conn)) {
      conn.send(hub.views.sessionFor(conn));
      hub.bind(seat.room, seat.member, conn);
      return;
    }
    const session = hub.views.sessionFor(conn);
    if (session.table || session.queue || session.invites.length || session.called) conn.send(session);
  };

  // ───────── cambios desde fuera ─────────

  hub.permissionChanged = (userId) => {
    const user = ctx.services.users.getById(userId), key = `u${userId}`, seat = hub.seats.get(key);
    if (!user) return;
    if (user.onlinePermission !== 'all') hub.queue.leave(key, 'not_allowed');
    if (seat && user.onlinePermission === 'off') hub.leave(seat.room, seat.member, 'not_allowed');
    for (const conn of ctx.gateway.connectionsOfUser(userId)) if (conn.tables) conn.send(hub.views.sessionFor(conn));
  };
  hub.closeWaiting = (off = () => true) => {
    hub.queue.leaveAll('mode_off', off);
    for (const room of [...hub.rooms.values()]) if (room.phase === 'lobby' && off(room.game)) hub.closeRoom(room, 'mode_off');
  };
  /** El profe ha tocado los interruptores. */
  hub.controlChanged = () => { if (!hub.closed && Object.keys(hub.games).some((id) => !hub.gameOn(id))) hub.closeWaiting((id) => !hub.gameOn(id)); };
  hub.anonymize = (member) => { member.userId = null; member.name = DELETED_PLAYER_NAME; };
  hub.releaseUser = (userId) => {
    const key = `u${userId}`, seat = hub.seats.get(key);
    hub.queue.leave(key);
    hub.invites.forgetUser(userId);
    if (seat) hub.leave(seat.room, seat.member, 'left');
    for (const room of [...hub.rooms.values()]) {
      const gone = [...room.members.values()].filter((m) => m.userId === userId);
      if (gone.length) hub.run(room, () => { gone.forEach(hub.anonymize); hub.changed(room); });
    }
  };

  // ───────── consultas y cierre ─────────

  hub.tableOf = (userId) => {
    const seat = hub.seats.get(`u${userId}`);
    return seat && !seat.room.batch && inGame(seat.room, seat.member) ? { code: seat.room.code, game: seat.room.game } : null;      // la de un torneo no sale como «Tu partida sigue en marcha»: sale el torneo
  };
  /** `user`: quién pregunta, o null. De una mesa de clase no se le dice nada a quien no es de ella. */
  hub.roomInfo = (code, user = null) => {
    const room = hub.rooms.get(code);
    if (!room || room.quick || room.batch) return null;
    const info = hub.views.infoOf(room, { space: spaceIn(room), spaceToWatch: spaceToWatch(room) });
    return hub.extras[room.game]?.info ? extra(room, 'info', user, info) : info;
  };
  /** Las mesas de una clase a las que se puede entrar ahora, para quien es de ella: sin nombres, que un alumno no ve en ningún sitio quién más está en su clase. */
  hub.openIn = (group) => [...hub.rooms.values()].filter((room) => room.group === group && !room.byTeacher && room.phase === 'lobby' && !room.closed && hub.occupied(room) && spaceIn(room) > 0)
    .map((room) => ({ code: room.code, game: room.game, sign: room.sign, people: seated(room).length, max: hub.gameOf(room).seats.max(room.config), config: room.config }));
  /** La mesa en la que su profe ha puesto a esa persona, o null. Primero la que espera; si ya se juega, también: llega tarde. `group`: solo las de esa clase. */
  hub.placeOf = (userId, group = null) => {
    const mine = [...hub.rooms.values()].filter((room) => !room.closed && room.reserved.includes(userId) && (group === null || room.group === group));
    return mine.find((room) => room.phase === 'lobby') ?? mine[0] ?? null;
  };
  /** La mesa donde se está jugando esa partida, si sigue abierta: de un dibujo avisado, para borrarlo o quitar el lápiz. */
  hub.byGame = (gameId) => [...hub.rooms.values()].find((room) => room.gameId === gameId && !room.closed) ?? null;
  /** Paga lo jugado y la cierra: el profe, o que ya no hay clase. */
  hub.stopRoom = (room, reason) => {
    if (room.phase === 'playing') pay(room, seated(room).filter((m) => !m.left), { reason, winners: [] });
    hub.closeRoom(room, reason);
  };
  hub.stats = () => ({ rooms: hub.rooms.size, seats: hub.seats.size, queue: hub.queue.size(), invites: hub.invites.size(), timers: hub.timers.size });

  /** Mesas en espera que nadie toca. Las demás se cierran solas: a los 10 min de acabar, o a los 3 sin nadie. */
  hub.sweep = () => {
    for (const room of [...hub.rooms.values()]) if (room.phase === 'lobby' && ctx.now() - room.activityAt > hub.timings.lobbyIdleMs) hub.closeRoom(room, 'idle');
  };
  /** Apagado: guarda las mesas y la cola. El aviso (`server_restarting`) ya lo ha mandado el hub del Trivial, que se cierra antes. */
  hub.close = () => {
    if (hub.closed) return;
    const kept = hub.restart.save([...hub.rooms.values()]);
    for (const room of [...hub.rooms.values()]) {
      if (kept.has(room)) continue;
      if (room.phase === 'playing' && !room.batch) pay(room, seated(room).filter((m) => !m.left), { reason: 'alone', winners: [] });      // no se ha podido guardar: que al menos cobren lo hecho
      hub.closeRoom(room, 'closed');
    }
    hub.closed = true;
    clearInterval(sweepTimer);
    for (const handle of [...hub.timers]) handle.cancel();
    hub.queue.clear();
    hub.invites.clear();
    hub.rooms.clear();
    hub.seats.clear();
  };
  // ───────── las mesas de un lote (docs/TORNEO-AJEDREZ.md §7.1) ─────────

  /** Lo que sabe de sus mesas de lote el adaptador del juego (`batch`): el hub no pregunta qué es un tablero. Hoy solo lo tiene el ajedrez. */
  const lotOf = (room) => hub.gameOf(room).batch;
  const batchRoom = (code) => { const room = hub.rooms.get(code); return room?.batch && !room.closed ? room : null; };
  const batchPlaying = (code) => { const room = batchRoom(code); return room && room.phase === 'playing' && !room.engine.over() ? room : null; };
  /** Lo que hace falta para seguirla tal cual: lo mismo que pide `resume`. */
  function kept(room) {
    const { moves, acts, asked } = lotOf(room).kept(room.engine.t.state), { bank, playedMs } = room.engine.snapshot();
    return { moves, bank, acts, playedMs, gameId: room.gameId, asked };
  }
  /**
   * Abre una mesa de un lote ya empezada: sin sala de espera, sin soltar lo que esa gente tenga en otros juegos (el torneo ya la tiene y se ocupa él) y sin
   * pasar por las opciones que puede pedir una persona. `users`: [blancas, negras]. `paused`: empieza parada por quien lleva el lote.
   */
  hub.startBatch = ({ batch, game = 'chess', config = {}, users, resume = null, paused = false } = {}) => {
    if (hub.closed) throw tableError('server_restarting');
    const bad = (message, field) => errors.validation(message, { field });
    if (batch === null || batch === undefined || !hub.batches.has(batch)) throw bad('Ese lote no existe.', 'batch');
    const lote = typeof game === 'string' && Object.hasOwn(hub.games, game) ? hub.games[game].batch : null;
    if (!lote) throw bad('Ese juego no existe.', 'game');
    const options = config !== null && typeof config === 'object' && !Array.isArray(config) ? lote.config(config) : null;
    if (!options) throw bad('Esas opciones no valen.', 'config');
    if (!Array.isArray(users) || users.length !== 2 || users[0] === users[1]) throw bad('Hacen falta dos personas.', 'users');
    const accounts = users.map((id) => (Number.isInteger(id) ? ctx.services.users.getById(id) : null));
    if (accounts.some((user) => !user)) throw bad('Esa persona no existe.', 'users');
    const problem = resume === null ? null : lote.problem(resume);
    if (problem) throw bad(`Esa partida no se puede seguir (${problem}).`, 'resume');
    // quien tenga aquí otra mesa: si la está jugando, no se le quita (no debería pasar: lo mira el torneo); si ya acabó o esperaba, la deja
    const seats = users.map((id) => hub.seats.get(`u${id}`)).filter(Boolean);
    if (seats.some((seat) => inGame(seat.room, seat.member))) throw tableError('already_in_room');
    const live = [...hub.rooms.values()].filter((room) => room.batch === batch).length, { tables = 0 } = hub.batches.get(batch);
    if (live >= tables) assertSpace();                               // dentro de lo reservado cabe siempre
    for (const seat of seats) hub.leave(seat.room, seat.member, 'left');
    for (const id of users) hub.queue.leave(`u${id}`);
    const room = hub.blankRoom({ code: newCode(ctx), game, config: options, batch });
    hub.rooms.set(room.code, room);
    depth += 1;                                                       // los avisos, cuando la mesa ya esté entera
    try {
      const players = accounts.map((user) => addMember(room, user, `u${user.id}`, { sits: true }));
      hub.startWith(room, players, 0, null, [], resume);
      if (paused) hub.run(room, () => { if (room.engine.stop('host')) hub.changed(room); });
    } catch (err) {
      for (const [key, seat] of [...hub.seats]) if (seat.room === room) hub.seats.delete(key);
      hub.closeRoom(room, 'closed');
      throw err;
    } finally { depth -= 1; if (!depth) flush(); }
    return { code: room.code };
  };
  /** La para quien lleva el lote: no se quita porque vuelva la gente. */
  hub.batchPause = (code) => { const room = batchPlaying(code); return Boolean(room) && Boolean(hub.run(room, () => room.engine.stop('host') && (hub.changed(room), true))); };
  /** Sigue. A quien le toca le quedan, como poco, `resumeTurnMs`. */
  hub.batchResume = (code) => { const room = batchPlaying(code); return Boolean(room) && Boolean(hub.run(room, () => room.engine.go() && (hub.changed(room), true))); };
  /** Más reloj para las dos personas. `ms` de reloj, como los minutos de la partida: en las pruebas se acelera con `gameScale`. */
  hub.batchTime = (code, ms) => { const room = batchPlaying(code); return Boolean(room) && Number.isFinite(ms) && ms > 0 && Boolean(hub.run(room, () => room.engine.addTime(Math.round(ms * hub.timings.gameScale)))); };
  /** El resultado lo pone quien lleva el lote; la mesa acaba como cualquier otra (paga, se apunta y avisa con `ended`). */
  hub.batchEnd = (code, result) => {
    const room = batchPlaying(code);
    if (!room || !['w', 'b', 'draw'].includes(result)) return false;
    return Boolean(hub.run(room, () => room.engine.rule(result)));
  };
  hub.batchPeek = (code) => { const room = batchPlaying(code); return room ? kept(room) : null; };
  hub.batchTake = (code) => {
    const room = batchPlaying(code);
    if (!room) return null;
    const out = kept(room);
    hub.closeRoom(room, 'left');                                      // sin resultado y sin pagar: la rehace quien lleva el lote
    return out;
  };
  /** El tablero en pequeño. `c`: lo que le queda a cada reloj ahora; corren en quien lo pinta. */
  hub.glance = (code) => {
    const room = batchRoom(code);
    if (!room?.engine) return null;
    const { b, t, l, k, p, f } = lotOf(room).glance(room.engine.t.state);
    return { b, t, l, c: room.engine.snapshot().bank, k, p, ...(f && { f: true }) };
  };

  hub.recover = () => hub.restart.recover();
  hub.serving = () => hub.restart.serving();

  hub.addMember = addMember;
  hub.views = createViews(hub);
  hub.queue = createQueue(hub);
  hub.invites = createInvites(hub);
  hub.restart = createRestart(hub);
  hub.ink = createInk(hub);
  hub.teacher = createTeacher(hub);

  const sweepTimer = setInterval(() => {
    try { hub.sweep(); } catch (err) { ctx.log.error('Clásicos: fallo en el barrido de mesas:', err); }
  }, TABLE_TIMINGS.sweepMs);
  sweepTimer.unref();
  return hub;
}
