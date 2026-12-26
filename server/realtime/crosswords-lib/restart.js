// Los crucigramas en línea sobreviven a una actualización del juego (docs/CRUCIGRAMAS.md §6.6; el modelo es docs/AULA.md §4).
//   hub.close()  → save()      guarda las salas y la cola en crossword_saved_rooms: sin soluciones, solo lo ya destapado
//   srv.listen() → recover()   las recupera, con su código, sus asientos y sus tableros, y las borra en la MISMA transacción
//                → serving()   el servidor ya escucha: empieza a contar el tiempo para volver
//                → returned()  alguien ha vuelto o se ha ido
// Lo que estaba en juego vuelve en pausa (phase 'paused') y sigue, con su cuenta atrás, cuando están todos o a los 30 s con los
// que haya. En cada jugador, `restart` es 'away' (estaba y no ha vuelto), 'back' (ha vuelto) o null (no estaba conectado).
import { ROOM } from '../../../shared/constants.js';
import { CROSSWORD_ONLINE } from '../../../shared/crosswords.js';
import { boardFits } from '../../lib/crosswordBoard.js';
import { codeTaken } from '../lib/shared-seats.js';
import { activePlayers, isPlaying } from './views.js';

/** Formato de lo guardado: si cambia, súbelo. Lo de otra versión se da por perdido. */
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
    insert: db.prepare('INSERT INTO crossword_saved_rooms (version, saved_at, state) VALUES (?, ?, ?)'),
    all: db.prepare('SELECT id, version, saved_at AS savedAt, state FROM crossword_saved_rooms ORDER BY id'),
    clear: db.prepare('DELETE FROM crossword_saved_rooms'),
  };
  /** Salas que no se han podido recuperar: identidad → código, para decírselo a quien vuelva. */
  const lost = new Map();
  let recovered = [];
  let done = false;

  // ───────── guardar ─────────

  const packPlayer = ({ conn, graceTimer, connected, restart, ...player }) => ({ ...player, there: connected || restart === 'away' });

  function pack(room, now) {
    const { players, banned, timers, timer, restart, savedAt, closed, seatsUntil, ...plain } = room;
    const left = room.phase === 'playing' ? Math.max(0, room.match.endsAt - now) : room.leftMs;
    return {
      ...plain, phase: isPlaying(room) ? 'paused' : room.phase, leftMs: isPlaying(room) ? left : null,
      players: [...players.values()].map(packPlayer), banned: [...banned],
      lingerMs: room.phase === 'finished' && timer ? Math.max(0, timer.dueAt - now) : null,
    };
  }

  /** @returns {Set<object>} las guardadas; las demás hay que cerrarlas como siempre */
  function save() {
    const kept = new Set();
    if (ctx.config.DATA_DIR === ':memory:') return kept;      // esa base desaparece con el proceso
    const now = ctx.now(), rows = [];
    for (const room of hub.rooms.values()) {
      try {
        // Si desde el arranque no ha vuelto nadie, cuenta la hora del primer guardado: una sala vacía no vive de reinicio en reinicio.
        rows.push([SAVE_VERSION, room.savedAt ?? now, JSON.stringify({ room: pack(room, now) }, plainOnly)]);
        kept.add(room);
      } catch (err) {
        ctx.log.error(`crucigramas en línea: no se ha podido guardar la sala ${room.code} al apagar:`, err);
      }
    }
    const queue = hub.queue.pack(now);
    if (queue.length) rows.push([SAVE_VERSION, now, JSON.stringify({ queue })]);
    if (!rows.length) return kept;
    try {
      ctx.tx(() => { for (const row of rows) sql.insert.run(...row); });
    } catch (err) {
      ctx.log.error('crucigramas en línea: no se han podido guardar las salas al apagar:', err);
      return new Set();
    }
    if (kept.size) ctx.log.info(`salas de crucigramas guardadas hasta el próximo arranque: ${kept.size}`);
    return kept;
  }

  // ───────── recuperar ─────────

  /** Lanza si lo guardado no se puede seguir jugando (o ya no existe ese crucigrama, o ha cambiado). */
  function unpack({ players, banned, ...plain }, savedAt) {
    if (!CROSSWORD_ONLINE.modes[plain.mode] || String(plain.code).length !== ROOM.codeLength || codeTaken(ctx, plain.code)) throw new Error('sala no válida');
    if (!['lobby', 'paused', 'finished'].includes(plain.phase)) throw new Error('fase no válida');
    const now = ctx.now();
    const room = {
      ...hub.blankRoom(plain), ...plain, savedAt, banned: new Set(banned), activityAt: now, restart: { resumesAt: null, due: false },
      players: new Map(players.map(({ there, ...player }) => [player.id, { ...player, conn: null, graceTimer: null, connected: false, restart: there ? 'away' : null, disconnectedAt: there ? now : player.disconnectedAt }])),
    };
    if (room.phase !== 'lobby') {
      const puzzle = ctx.services.crosswordContent.get(room.match?.puzzle);
      const boards = room.mode === 'duo' ? [room.match?.board] : activePlayers(room).map((player) => player.board);
      if (!puzzle || !boards.every((board) => boardFits(puzzle, board))) throw new Error('el crucigrama ha cambiado');
    }
    return room;
  }

  function drop(room) {
    for (const handle of [...room.timers]) handle.cancel();
    room.closed = true;
    if (hub.rooms.get(room.code) === room) hub.rooms.delete(room.code);
    for (const [key, { room: owner, member }] of hub.seats) {
      if (owner !== room) continue;
      hub.seats.delete(key);
      ctx.services.presence?.donePlaying(member.userId, room.code);
    }
  }

  function revive(state, row) {
    const waiting = state.players.filter((player) => player.there && !player.left).map((player) => player.key);
    let room = null;
    try {
      if (row.version !== SAVE_VERSION || ctx.now() - row.savedAt > MAX_AGE_MS) throw new Error('es de hace demasiado o de otra versión');
      return ctx.tx(() => {
        room = unpack(state, row.savedAt);
        hub.rooms.set(room.code, room);
        for (const player of activePlayers(room)) {
          if (hub.seats.has(player.key)) throw new Error('asiento repetido');
          hub.seats.set(player.key, { room, member: player });
          if (isPlaying(room)) ctx.services.presence?.setPlaying(player.userId, { mode: 'crosswords', code: room.code });
        }
        for (const player of [...room.players.values()]) {      // cuentas borradas, o a las que ya no se deja jugar en línea
          const user = player.userId === null ? null : ctx.services.users.getById(player.userId);
          if (!user) hub.anonymize(player);
          if ((!user || user.onlinePermission === 'off') && !player.left) hub.leave(room, player, user ? 'not_allowed' : 'left');
        }
        return room;
      });
    } catch (err) {
      ctx.log.warn(`crucigramas en línea: la sala ${state.code} no se recupera: ${err.message}`);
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
          const state = JSON.parse(row.state);
          if (state.queue && row.version === SAVE_VERSION) hub.queue.unpack(state.queue, ctx.now() - MAX_AGE_MS);
          const room = state.room && revive(state.room, row);
          if (room && !room.closed) recovered.push(room);
        }
        hub.controlChanged();                                   // quizá el profe lo tiene ahora apagado
        sql.clear.run();
      });
      if (recovered.length) ctx.log.info(`salas de crucigramas recuperadas: ${recovered.length}`);
    } catch (err) {
      ctx.log.error('crucigramas en línea: no se han podido recuperar las salas guardadas:', err);
      for (const room of [...hub.rooms.values()]) drop(room);
      hub.queue.clear();
      lost.clear();
      recovered = [];
    } finally {
      if (rows.length) {
        try {
          db.pragma(`secure_delete = ${Number(secure)}`);
          db.pragma('wal_checkpoint(TRUNCATE)');
        } catch (err) { ctx.log.warn(`crucigramas en línea: no se ha podido vaciar el diario de la base: ${err.message}`); }
      }
    }
  }

  // ───────── esperar a los que vuelven ─────────

  function serving() {
    const now = ctx.now(), { reconnectGraceMs, restartWaitMs } = hub.timings;
    hub.queue.waitBack(reconnectGraceMs);
    if (lost.size) hub.later(MAX_AGE_MS, () => lost.clear());
    for (const room of recovered.splice(0)) {
      if (room.closed) continue;
      const paused = room.phase === 'paused';
      room.restart = { resumesAt: paused ? now + restartWaitMs : null, due: false };
      room.seatsUntil = now + reconnectGraceMs;
      hub.later(reconnectGraceMs, () => seatsExpired(room), room);
      if (paused) hub.later(restartWaitMs, () => { if (room.restart) { room.restart.due = true; returned(room); } }, room);
      if (room.phase === 'finished') hub.engine.linger(room, Math.max(reconnectGraceMs, room.lingerMs ?? 0));
    }
  }

  /** ¿Se puede dejar de esperar? Con todos aquí, o pasado el rato con los que haya (sin nadie, con el primero que llegue). */
  function returned(room) {
    if (!room.restart) return;
    const players = activePlayers(room), all = !players.some((player) => player.restart === 'away');
    if (room.phase !== 'paused') { if (all) room.restart = null; return; }
    if (!players.some((player) => player.connected) || !(all || room.restart.due)) return;
    room.restart = null;
    for (const player of players) player.restart = null;
    hub.engine.countdown(room, Math.max(room.leftMs ?? 0, hub.timings.restartMinMs));
  }

  /** Se acabó el tiempo para volver: fuera quien no esté. Si no ha vuelto nadie, cuenta lo jugado. */
  function seatsExpired(room) {
    const missing = activePlayers(room).filter((player) => !player.connected && !player.graceTimer);
    if (isPlaying(room) && missing.length === activePlayers(room).length) hub.engine.finish(room, 'time');
    for (const player of missing) hub.leave(room, player, 'timeout');
    if (room.closed || !room.restart || room.phase === 'paused') return;
    room.restart = null;
    hub.broadcastRoom(room);
  }

  /** La sala de esta conexión no se pudo recuperar: se le dice una vez. */
  function tellLost(conn) {
    const code = lost.get(conn.key);
    if (!code) return;
    lost.delete(conn.key);
    conn.send({ t: 'cw_room_left', code, reason: 'server_closing' });
  }

  return { save, recover, serving, returned, tellLost };
}
