// Clásicos · LAS MESAS SOBREVIVEN A UNA ACTUALIZACIÓN (docs/CLASICOS.md §15). Modelo: board-lib/restart.js.
//   hub.close()  → save(rooms)  guarda las mesas en classic_saved_tables, paradas y con lo que le quedaba a cada reloj, y la cola
//   srv.listen() → recover()    las recupera, con su código y sus asientos, y las borra en la MISMA transacción
//                → serving()    el servidor ya escucha: empieza a contar el tiempo para volver
//   tellLost(conn)              su mesa no se pudo recuperar
// Quién ha vuelto y cuándo se sigue lo lleva el motor (engine.js): con todos, o a los 30 s con dos como mínimo.
import { ROOM } from '../../../shared/constants.js';
import { CLASSICS_MODE, S2C } from '../../../shared/clasicos/online.js';
import { codeTaken } from '../lib/shared-seats.js';

/** Se sube si cambia la forma de lo guardado: lo de otra versión se tira y a quien vuelve se le dice. */
export const SAVE_VERSION = 1;

/** JSON.stringify calla los Map, los Set y las funciones: mejor enterarse que guardar una mesa a la que le falta algo. */
function plainOnly(key, value) {
  if (value instanceof Map || value instanceof Set || typeof value === 'function') throw new TypeError(`no se sabe guardar «${key}»`);
  return value;
}

export function createRestart(hub) {
  const { ctx } = hub, { db } = ctx;
  const inMemory = ctx.config.DATA_DIR === ':memory:';      // esa base desaparece con el proceso: ni se guarda ni hay nada que recuperar
  /** Mesas que no se han podido recuperar: identidad → código, para decírselo a quien vuelva. */
  const lost = new Map();
  let recovered = [], done = false;

  // ───────── guardar ─────────

  function pack(room, now) {
    const { members, banned, timers, tick, again, againTimer, closeTimer, closesAt, engine, savedAt, closed, ...plain } = room;
    return {
      ...plain, engine: engine ? engine.save() : null, banned: [...banned], lingerMs: room.phase === 'finished' ? Math.max(0, (closesAt ?? now) - now) : null,
      members: [...members.values()].map(({ conn, graceTimer, connected, there, ...member }) => ({ ...member, there: connected || there === true })),
    };
  }
  /** @returns {Set<object>} las guardadas; las demás hay que cerrarlas como siempre */
  function save(rooms) {
    const now = ctx.now(), kept = new Set(), rows = [], queue = hub.queue.pack(now);
    if (inMemory || (!rooms.length && !queue.length)) return kept;
    for (const room of rooms) {
      if (room.batch) continue;                // las de un torneo no se guardan aquí: las rehace él (docs/TORNEO-AJEDREZ.md §10)
      try {
        // Si desde el arranque no ha vuelto nadie, cuenta la hora del primer guardado: una mesa vacía no vive de reinicio en reinicio.
        rows.push([SAVE_VERSION, room.savedAt ?? now, JSON.stringify({ room: pack(room, now) }, plainOnly)]);
        kept.add(room);
      } catch (err) {
        ctx.log.error(`Clásicos: no se ha podido guardar la mesa ${room.code} al apagar:`, err);
      }
    }
    if (queue.length) rows.push([SAVE_VERSION, now, JSON.stringify({ queue })]);
    try {
      const insert = db.prepare('INSERT INTO classic_saved_tables (version, saved_at, state) VALUES (?, ?, ?)');
      ctx.tx(() => { for (const row of rows) insert.run(...row); });
    } catch (err) {
      ctx.log.error('Clásicos: no se han podido guardar las mesas al apagar:', err);
      return new Set();
    }
    if (kept.size) ctx.log.info(`mesas de Clásicos guardadas hasta el próximo arranque: ${kept.size}`);
    return kept;
  }

  // ───────── recuperar ─────────

  /** Lanza si lo guardado no se puede seguir jugando. */
  function unpack({ members, banned, lingerMs, engine, ...plain }, savedAt) {
    if (plain.group && plain.batch) Object.assign(plain, { batch: null, byTeacher: true });      // así se guardaban las que reparte el profe antes de que hubiera torneos
    const game = Object.hasOwn(hub.games, plain.game) ? hub.games[plain.game] : null;
    if (String(plain.code).length !== ROOM.codeLength || codeTaken(ctx, plain.code) || plain.batch) throw new Error('mesa no válida');
    if (!game || !['lobby', 'playing', 'finished'].includes(plain.phase) || game.config.merge(plain.config, {}).problem) throw new Error('juego, fase u opciones no válidos');
    if (plain.phase !== 'lobby' && !engine) throw new Error('falta la partida');
    const room = {
      ...hub.blankRoom(plain), ...plain, savedAt, lingerMs, banned: new Set(banned), activityAt: ctx.now(),
      members: new Map(members.map((member) => [member.id, { ...member, conn: null, graceTimer: null, connected: false }])),
    };
    if (engine) room.engine = hub.engineFor(room, { saved: engine });
    hub.teacher.recovered(room);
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
  const stay = (room) => [...room.members.values()].filter((member) => !member.left);
  function revive(state, row) {
    const waiting = state.members.filter((member) => member.there && !member.left).map((member) => member.key);
    let room = null;
    try {
      if (row.version !== SAVE_VERSION || ctx.now() - row.savedAt > hub.timings.restartMaxMs) throw new Error('es de hace demasiado o de otra versión');
      return ctx.tx(() => {
        room = unpack(state, row.savedAt);
        hub.rooms.set(room.code, room);
        for (const member of stay(room)) {
          if (hub.seats.has(member.key)) throw new Error('asiento repetido');
          hub.seats.set(member.key, { room, member });
          if (room.phase === 'playing' && member.seat !== null && !hub.sitsElsewhere(member.key)) ctx.services.presence?.setPlaying(member.userId, { mode: CLASSICS_MODE, code: room.code });
        }
        // con una versión anterior de por medio, alguien ha podido empezar otra cosa: allí está jugando, y aquí deja su sitio
        for (const member of stay(room)) if (hub.sitsElsewhere(member.key)) hub.leave(room, member, 'left');
        for (const member of [...room.members.values()]) {      // cuentas borradas, o a las que ya no se deja jugar en línea
          const user = member.userId === null ? null : ctx.services.users.getById(member.userId);
          if (!user) hub.anonymize(member);
          if ((!user || user.onlinePermission === 'off') && !member.left) hub.leave(room, member, user ? 'not_allowed' : 'left');
        }
        return room;
      });
    } catch (err) {
      ctx.log.warn(`Clásicos: la mesa ${state.code} no se recupera: ${err.message}`);
      if (room) drop(room);
      for (const key of waiting) lost.set(key, state.code);
      return null;
    }
  }

  /** Recupera lo guardado y lo borra. Una vez, con todo cargado y antes de escuchar. Nunca lanza. */
  function recover() {
    if (done || inMemory) return;
    done = true;
    let secure = 0, rows = [];
    try {
      if (!db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'classic_saved_tables'").get()) return;      // la crea la migración 565: sin ella no hay nada que recuperar
      rows = db.prepare('SELECT id, version, saved_at AS savedAt, state FROM classic_saved_tables ORDER BY id').all();
      if (!rows.length) return;
      secure = db.pragma('secure_delete', { simple: true });    // lleva nombres de niños: al borrarlo se sobrescribe con ceros
      db.pragma('secure_delete = ON');
      ctx.tx(() => {
        for (const row of rows) {
          const { room: state, queue } = JSON.parse(row.state);
          if (queue && row.version === SAVE_VERSION) hub.queue.unpack(queue, ctx.now() - hub.timings.restartMaxMs);
          const room = state ? revive(state, row) : null;
          if (room && !room.closed) recovered.push(room);
        }
        hub.controlChanged();                                   // quizá el profe lo tiene ahora apagado
        db.prepare('DELETE FROM classic_saved_tables').run();
      });
      if (recovered.length) ctx.log.info(`mesas de Clásicos recuperadas: ${recovered.length}`);
    } catch (err) {
      ctx.log.error('Clásicos: no se han podido recuperar las mesas guardadas:', err);
      for (const room of [...hub.rooms.values()]) drop(room);
      lost.clear();
      recovered = [];
    } finally {
      if (rows.length) {
        try {
          db.pragma(`secure_delete = ${Number(secure)}`);
          db.pragma('wal_checkpoint(TRUNCATE)');
        } catch (err) { ctx.log.warn(`Clásicos: no se ha podido vaciar el diario de la base: ${err.message}`); }
      }
    }
  }

  function serving() {
    const { restartMaxMs, lobbySeatMs, finishedMs } = hub.timings;
    if (lost.size) hub.later(restartMaxMs, () => lost.clear());
    hub.queue.waitBack(lobbySeatMs);
    for (const room of recovered.splice(0)) {
      if (room.closed) continue;
      for (const member of stay(room)) if (!member.connected && !(room.phase === 'playing' && member.seat !== null)) hub.waitBack(room, member);
      if (room.phase === 'finished') hub.linger(room, Math.min(finishedMs, Math.max(lobbySeatMs, room.lingerMs ?? 0)));
      if (room.phase !== 'playing') continue;
      room.engine.serving();
      hub.schedule(room);
    }
  }

  /** La mesa de esta conexión no se pudo recuperar: se le dice una vez. */
  function tellLost(conn) {
    const code = lost.get(conn.key);
    if (!code) return;
    lost.delete(conn.key);
    conn.send({ t: S2C.left, code, reason: 'lost' });
  }

  return { save, recover, serving, tellLost };
}
