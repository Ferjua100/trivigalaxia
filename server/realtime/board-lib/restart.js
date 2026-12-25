// «El Gran Viaje» en línea · LAS PARTIDAS SOBREVIVEN A UNA ACTUALIZACIÓN (docs/AULA.md §4 y docs/TABLERO-ONLINE.md §7). Modelo:
// crosswords-lib/restart.js.
//   hub.close()  → save(rooms)  guarda las salas en board_saved_rooms, con las preguntas en juego y sus claves
//   srv.listen() → recover()    las recupera, con su código, sus asientos y su tablero, y las borra en la MISMA transacción
//                → serving()    el servidor ya escucha: empieza a contar el tiempo para volver
//                → returned(room)   alguien ha vuelto o se ha ido: ¿se puede seguir?     tellLost(conn)   su sala no se pudo recuperar
// Lo que estaba en juego vuelve en pausa (phase 'paused') y sigue cuando están todos o a los 30 s con los que haya, dos como mínimo.
// En cada jugador, `restart` es 'away' (estaba y no ha vuelto), 'back' (ha vuelto) o null (no estaba conectado).
import { ROOM } from '../../../shared/constants.js';
import { BOARD_MODE, S2C, mergeConfig } from '../../../shared/tablero/online.js';
import { isMap } from '../../../shared/tablero/mapas/datos.js';
import { activePlayers, isPlaying } from './views.js';

/** Se sube si cambia la forma de lo guardado: lo de otra versión se tira y a quien vuelve se le dice. */
export const SAVE_VERSION = 1;
export const MAX_AGE_MS = 15 * 60_000;

/** JSON.stringify calla los Map, los Set y las funciones: mejor enterarse que guardar una sala a la que le falta algo. */
function plainOnly(key, value) {
  if (value instanceof Map || value instanceof Set || typeof value === 'function') throw new TypeError(`no se sabe guardar «${key}»`);
  return value;
}

export function createRestart(hub) {
  const { ctx } = hub;
  const { db } = ctx;
  const sql = {
    insert: db.prepare('INSERT INTO board_saved_rooms (version, saved_at, state) VALUES (?, ?, ?)'),
    all: db.prepare('SELECT id, version, saved_at AS savedAt, state FROM board_saved_rooms ORDER BY id'),
    clear: db.prepare('DELETE FROM board_saved_rooms'),
  };
  /** Salas que no se han podido recuperar: identidad → código, para decírselo a quien vuelva. */
  const lost = new Map();
  let recovered = [], done = false;

  // ───────── guardar ─────────

  const packPlayer = ({ conn, graceTimer, connected, restart, ...player }) => ({ ...player, there: connected || restart === 'away' });

  function pack(room, now) {
    hub.game.pause(room, now);
    const { players, banned, timers, timer, clockTimer, beat, miniNews, restart, savedAt, closed, seatsUntil, ...plain } = room;
    return { ...plain, players: [...players.values()].map(packPlayer), banned: [...banned], lingerMs: room.phase === 'finished' ? Math.max(0, (room.closesAt ?? now) - now) : null };
  }

  /** @returns {Set<object>} las guardadas; las demás hay que cerrarlas como siempre */
  function save(rooms) {
    const kept = new Set(), rows = [];
    if (ctx.config.DATA_DIR === ':memory:' || !rooms.length) return kept;      // esa base desaparece con el proceso
    const now = ctx.now();
    for (const room of rooms) {
      try {
        // Si desde el arranque no ha vuelto nadie, cuenta la hora del primer guardado: una sala vacía no vive de reinicio en reinicio.
        rows.push([SAVE_VERSION, room.savedAt ?? now, JSON.stringify(pack(room, now), plainOnly)]);
        kept.add(room);
      } catch (err) {
        ctx.log.error(`El Gran Viaje: no se ha podido guardar la sala ${room.code} al apagar:`, err);
      }
    }
    if (!rows.length) return kept;
    try {
      ctx.tx(() => { for (const row of rows) sql.insert.run(...row); });
    } catch (err) {
      ctx.log.error('El Gran Viaje: no se han podido guardar las salas al apagar:', err);
      return new Set();
    }
    ctx.log.info(`salas de El Gran Viaje guardadas hasta el próximo arranque: ${kept.size}`);
    return kept;
  }

  // ───────── recuperar ─────────

  /** Lanza si lo guardado no se puede seguir jugando. */
  function unpack({ players, banned, lingerMs, ...plain }, savedAt) {
    if (String(plain.code).length !== ROOM.codeLength || hub.rooms.has(plain.code) || ctx.services.online?.rooms.has(plain.code) || ctx.services.crosswordRooms?.rooms.has(plain.code)) throw new Error('sala no válida');
    if (!['lobby', 'paused', 'finished'].includes(plain.phase) || mergeConfig(plain.config, {}).problem) throw new Error('fase o configuración no válida');
    if (plain.phase === 'paused' && !(plain.pausedFrom === 'map' ? plain.map : plain.game && isMap(plain.game.mapa))) throw new Error('falta la partida');
    const now = ctx.now();
    return {
      ...hub.blankRoom(plain), ...plain, savedAt, lingerMs, banned: new Set(banned), activityAt: now, restart: { resumesAt: null, due: false },
      players: new Map(players.map(({ there, ...player }) => [player.id, { ...player, conn: null, graceTimer: null, connected: false, restart: there && !player.left ? 'away' : null, disconnectedAt: there ? now : player.disconnectedAt }])),
    };
  }

  function drop(room) {
    for (const handle of [...room.timers]) handle.cancel();
    room.closed = true;
    if (hub.rooms.get(room.code) === room) hub.rooms.delete(room.code);
    for (const [key, { room: owner, member }] of hub.seats) {
      if (owner !== room) continue;
      hub.seats.delete(key);
      ctx.services.presence?.setPlaying(member.userId, null);
    }
  }

  function revive(state, row) {
    const waiting = state.players.filter((player) => player.there && !player.left).map((player) => player.key);
    let room = null;
    try {
      if (row.version !== SAVE_VERSION || ctx.now() - row.savedAt > MAX_AGE_MS) throw new Error('es de hace demasiado o de otra versión');
      return ctx.tx(() => {
        room = unpack(state, row.savedAt);
        if (room.game) hub.questions.refresh(room.game);
        hub.rooms.set(room.code, room);
        for (const player of activePlayers(room)) {
          if (hub.seats.has(player.key)) throw new Error('asiento repetido');
          hub.seats.set(player.key, { room, member: player });
          if (isPlaying(room) && !hub.sitsElsewhere(player.key)) ctx.services.presence?.setPlaying(player.userId, { mode: BOARD_MODE.id, code: room.code });
        }
        // con una versión anterior de por medio, alguien ha podido empezar otra cosa: allí está jugando, y aquí deja su sitio
        for (const player of activePlayers(room)) if (hub.sitsElsewhere(player.key)) hub.leave(room, player, 'left');
        for (const player of [...room.players.values()]) {      // cuentas borradas, o a las que ya no se deja jugar en línea
          const user = player.userId === null ? null : ctx.services.users.getById(player.userId);
          if (!user) hub.anonymize(player);
          if ((!user || user.onlinePermission === 'off') && !player.left) hub.leave(room, player, user ? 'not_allowed' : 'left');
        }
        return room;
      });
    } catch (err) {
      ctx.log.warn(`El Gran Viaje: la sala ${state.code} no se recupera: ${err.message}`);
      if (room) drop(room);
      for (const key of waiting) lost.set(key, state.code);
      return null;
    }
  }

  /** Recupera lo guardado y lo borra. Una vez, con todo cargado y antes de escuchar. Nunca lanza. */
  function recover() {
    if (done) return;
    done = true;
    let secure = 0, rows = [];
    try {
      rows = sql.all.all();
      if (!rows.length) return;
      secure = db.pragma('secure_delete', { simple: true });    // lleva nombres de niños: al borrarlo se sobrescribe con ceros
      db.pragma('secure_delete = ON');
      ctx.tx(() => {
        for (const row of rows) {
          const room = revive(JSON.parse(row.state), row);
          if (room && !room.closed) recovered.push(room);
        }
        hub.controlChanged();                                   // quizá el profe lo tiene ahora apagado
        sql.clear.run();
      });
      if (recovered.length) ctx.log.info(`salas de El Gran Viaje recuperadas: ${recovered.length}`);
    } catch (err) {
      ctx.log.error('El Gran Viaje: no se han podido recuperar las salas guardadas:', err);
      for (const room of [...hub.rooms.values()]) drop(room);
      lost.clear();
      recovered = [];
    } finally {
      if (rows.length) {
        try {
          db.pragma(`secure_delete = ${Number(secure)}`);
          db.pragma('wal_checkpoint(TRUNCATE)');
        } catch (err) { ctx.log.warn(`El Gran Viaje: no se ha podido vaciar el diario de la base: ${err.message}`); }
      }
    }
  }

  // ───────── esperar a los que vuelven ─────────

  function serving() {
    const now = ctx.now(), { reconnectGraceMs, restartWaitMs, finishedLingerMs } = hub.timings;
    if (lost.size) hub.later(MAX_AGE_MS, () => lost.clear());
    for (const room of recovered.splice(0)) {
      if (room.closed) continue;
      const paused = room.phase === 'paused';
      room.restart = { resumesAt: paused ? now + restartWaitMs : null, due: false };
      room.seatsUntil = now + reconnectGraceMs;
      for (const player of activePlayers(room)) if (!player.connected && !(room.game && hub.game.pawnOf(room, player)?.away)) hub.waitBack(room, player, reconnectGraceMs);
      if (paused) hub.later(restartWaitMs, () => { if (room.restart) { room.restart.due = true; if (!returned(room)) hub.broadcastRoom(room); } }, room);
      if (room.phase === 'finished') hub.game.linger(room, Math.min(finishedLingerMs, Math.max(reconnectGraceMs, room.lingerMs ?? 0)));
      // Los que ya descansaban o no estaban: si nadie va a volver, no hay a quién esperar.
      hub.later(reconnectGraceMs + 1, () => { if (!activePlayers(room).some((player) => player.connected || player.graceTimer)) { if (room.game) hub.game.abandon(room); hub.closeRoom(room, 'timeout'); } }, room);
    }
  }

  /** ¿Se puede dejar de esperar? Con todos aquí, o pasado el rato con los que haya: dos como mínimo. @returns {boolean} si se ha seguido (y ya se ha avisado) */
  function returned(room) {
    if (!room.restart) return false;
    const players = activePlayers(room), all = !players.some((player) => player.restart === 'away');
    if (room.phase !== 'paused') { if (all) room.restart = null; return false; }
    // Mientras aún pueda volver alguien, hacen falta dos; después, su ficha descansa y sigue quien esté.
    const need = players.some((player) => !player.connected && player.graceTimer) ? BOARD_MODE.minPlayers : 1;
    if (players.filter((player) => player.connected).length < need || !(all || room.restart.due)) return false;
    for (const player of players) player.restart = null;
    hub.game.unpause(room);
    return true;
  }

  /** La sala de esta conexión no se pudo recuperar: se le dice una vez. */
  function tellLost(conn) {
    const code = lost.get(conn.key);
    if (!code) return;
    lost.delete(conn.key);
    conn.send({ t: S2C.left, code, reason: 'restart_lost' });
  }

  return { save, recover, serving, returned, tellLost };
}
