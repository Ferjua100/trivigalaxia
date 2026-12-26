// Las clases no se cortan al actualizar (docs/AULA.md §4). Al apagarse ordenadamente, cada sala se guarda en la base
// (tabla saved_rooms) sin cobrar ni informar; al arrancar, antes de escuchar, se recupera con su código, sus asientos y su
// partida, y se borra en la MISMA transacción: ni se recupera ni se paga dos veces.
//
//   hub.close()  → save()      guarda las salas y la cola
//   srv.listen() → recover()   las recupera (o las da por perdidas) y las borra de la base
//                → serving()   el servidor ya escucha: empieza la espera a los que vuelven
//                → returned()  alguien ha vuelto (hub.bind) o se ha ido (hub.leave)
//
// Una sala recuperada lleva `room.restart` mientras se espera a la gente. Si estaba en juego vuelve en pausa
// ('server_restarted'): la clase sigue cuando lo dice el profe; las demás, solas. En cada miembro, `restart` es 'away' (estaba
// y no ha vuelto), 'back' (ha vuelto) o null (no estaba conectado al apagarse, o ha entrado después).
//
// El modo torneo (docs/TORNEO.md §9.1) guarda lo suyo en la misma tabla, con mode 'tournament': aquí solo se apartan esas filas, que recupera y borra
// él DESPUÉS, cuando sus duelos ya están en memoria. Un duelo vuelve en pausa y se queda así: solo lo reanuda el torneo.
import { DIFFICULTIES, ROOM, levelFromXp } from '../../../shared/constants.js';
import { TOURNAMENT_MODE } from '../../../shared/torneo/online.js';
import { DUEL, modeOf } from './config.js';
import { questionsIn } from './engine.js';
import { GAME_PHASES, activePlayers, isPlaying } from './views.js';

/**
 * Formato de lo guardado. Si cambia algo de una sala que haga ilegible lo anterior, súbelo: lo de otra versión no se sigue
 * jugando, solo se intenta terminar (unpack() tiene que saber leer aún la partida para que una clase no pierda su informe).
 */
export const SAVE_VERSION = 1;
/** Lo guardado hace más de esto ya no se recupera: la partida termina. */
export const MAX_AGE_MS = 15 * 60_000;
export const RESTART_REASON = 'server_restarted';

const PHASES = new Set(['lobby', ...GAME_PHASES, 'finished']);

/** JSON.stringify calla los Map, los Set y las funciones: mejor enterarse que guardar una sala a la que le falta algo. */
function plainOnly(key, value) {
  if (value instanceof Map || value instanceof Set || typeof value === 'function') throw new TypeError(`no se sabe guardar «${key}»`);
  return value;
}

/**
 * Lo guardado lleva nombres de niños: al borrarlo se sobrescribe con ceros (si no, viajaría en los huecos de una copia de la base). Se
 * llama antes de abrir la transacción que borra; devuelve la función que lo deja como estaba y vacía el diario.
 */
export function eraseForReal(ctx) {
  const { db } = ctx;
  const before = db.pragma('secure_delete', { simple: true });
  db.pragma('secure_delete = ON');
  return () => {
    try {
      db.pragma(`secure_delete = ${Number(before)}`);
      db.pragma('wal_checkpoint(TRUNCATE)');
    } catch (err) {
      ctx.log.warn(`online: no se ha podido vaciar el diario de la base: ${err.message}`);
    }
  };
}

/** ¿Es la fila de un torneo? Lo que no se pueda leer se queda aquí, que ya sabe decirlo y borrarlo. */
function isTournament(row) {
  if (row.kind !== 'room') return false;
  try { return JSON.parse(row.state)?.mode === TOURNAMENT_MODE.id; } catch { return false; }
}

export function createRestart(hub) {
  const { ctx } = hub;
  const { db } = ctx;
  const sql = {
    insert: db.prepare('INSERT INTO saved_rooms (kind, version, saved_at, state) VALUES (?, ?, ?, ?)'),
    all: db.prepare('SELECT id, kind, version, saved_at AS savedAt, state FROM saved_rooms ORDER BY id'),
    remove: db.prepare('DELETE FROM saved_rooms WHERE id = ?'),
  };
  /** Salas que se han dado por perdidas al arrancar: identidad → { code, reason }, para decírselo a quien vuelva. */
  const lost = new Map();
  let recovered = [];
  let done = false;

  // ───────── guardar ─────────

  const packMember = ({ conn, graceTimer, connected, restart, ...member }) => ({ ...member, there: connected || restart === 'away' });

  /** La sala en datos que caben en un JSON. Las preguntas van enteras una vez; lo demás las nombra por su número. */
  function pack(room, now) {
    const { host, players, match, banned, bannedNames, usedQuestionIds, savedAt, restart, timers, timer, idleTimer, lingerTimer, soonTimer, preload, preloadSounds, closed, ...plain } = room;
    const { round } = match ?? {};
    return {
      ...plain,
      host: host && packMember(host),
      players: [...players.values()].map(packMember),
      banned: [...banned], bannedNames: [...bannedNames], usedQuestionIds: [...usedQuestionIds],
      match: match && {
        ...match,
        round: round && { ...round, q: undefined, question: undefined, by: round.by && Object.fromEntries(Object.entries(round.by).map(([id, { q, question, ...part }]) => [id, part])) },
        history: match.history.map(({ q, votes, ...entry }) => ({ ...entry, votes: [...votes] })),
      },
      paused: isPlaying(room) ? room.paused ?? hub.engine.pauseAt(room, RESTART_REASON, now) : null,
      lingerMs: lingerTimer ? Math.max(0, lingerTimer.dueAt - now) : room.lingerMs ?? null,
    };
  }

  /**
   * Guarda todas las salas y la cola en una transacción. No cobra, no informa y no avisa a nadie.
   * @returns {Set<object>} las salas guardadas; las que falten hay que cerrarlas como siempre
   */
  function save() {
    const kept = new Set();
    if (ctx.config.DATA_DIR === ':memory:') return kept; // esa base desaparece con el proceso
    const now = ctx.now();
    const rows = [];
    for (const room of hub.rooms.values()) {
      try {
        // Si desde el arranque no ha vuelto nadie, cuenta la hora del primer guardado: una sala vacía no vive de reinicio en reinicio.
        rows.push(['room', SAVE_VERSION, room.savedAt ?? now, JSON.stringify(pack(room, now), plainOnly)]);
        kept.add(room);
      } catch (err) {
        ctx.log.error(`online: no se ha podido guardar la sala ${room.code} al apagar:`, err);
      }
    }
    const queue = hub.matchmaking.pack(now);
    if (queue.length) rows.push(['queue', SAVE_VERSION, now, JSON.stringify(queue)]);
    if (!rows.length) return kept;
    try {
      ctx.tx(() => { for (const row of rows) sql.insert.run(...row); });
    } catch (err) {
      ctx.log.error('online: no se han podido guardar las salas al apagar:', err);
      return new Set();
    }
    if (kept.size) ctx.log.info(`salas online guardadas hasta el próximo arranque: ${kept.size}`);
    return kept;
  }

  // ───────── recuperar ─────────

  function unpackMember({ there, ...member }) {
    return { ...member, conn: null, graceTimer: null, connected: false, restart: there ? 'away' : null, disconnectedAt: there ? ctx.now() : member.disconnectedAt };
  }

  /** Lanza si con esta pregunta no se puede jugar. */
  function checkQuestion(q) {
    const { questions } = ctx.services;
    const { key } = questions.toPublicQuestion(q);
    questions.face(q, key.order, { solved: true });
    if (!DIFFICULTIES[q.d] || ctx.services.maps.isGone(q) || [key.correct].flat().some((at) => at === undefined || at === -1)) throw new Error('pregunta no válida');
  }

  function unpackMatch(saved, { needsRound, over }) {
    if (!saved) return null;
    const entryAt = (index) => {
      const entry = saved.questions[index];
      if (!questionsIn(entry).every((q) => typeof q?.id === 'string')) throw new Error('falta una pregunta');
      return entry;
    };
    /** En un duelo cada cual puede tener la suya (engine.js, questionOf). */
    const questionAt = (index, who) => { const entry = entryAt(index); return entry.by ? entry.by[who] ?? questionsIn(entry)[0] : entry; };
    let { round } = saved;
    try {
      // Las que faltan se tienen que poder enseñar y corregir: si no, la partida se quedaría parada al llegar a ellas.
      if (!over) for (let index = Math.max(0, saved.index); index < saved.total; index++) questionsIn(entryAt(index)).forEach(checkQuestion);
      if (needsRound && !round) throw new Error('falta la pregunta en curso');
      // La cara de la pregunta se vuelve a hacer con el orden guardado: las direcciones de sus dibujos pueden haber cambiado.
      const faced = (part, who) => { const q = questionAt(round.index, who); return { ...part, q, question: ctx.services.questions.publicQuestion(q, part.key.order) }; };
      if (round?.by) round = { ...round, by: Object.fromEntries(Object.entries(round.by).map(([id, part]) => [id, faced(part, id)])) };
      if (round) round = { ...faced(round), ...(round.by && { by: round.by }) };
    } catch (err) {
      if (!over) throw err;
      round = null; // para terminar bastan las preguntas ya corregidas
    }
    return {
      ...saved, round,
      history: saved.history.map((entry) => ({ ...entry, q: questionAt(entry.index, entry.who), votes: new Map(entry.votes) })),
    };
  }

  /** Lanza si lo guardado no tiene sentido. Con `over` (solo se va a terminar) no hace falta que esté bien la pregunta en curso. */
  function unpack({ host, players, match, banned, bannedNames, usedQuestionIds, lingerMs, ...plain }, savedAt, over) {
    const playing = GAME_PHASES.includes(plain.phase);
    if (!modeOf(plain.mode) || Boolean(plain.duel) !== (plain.mode === DUEL) || !PHASES.has(plain.phase) || String(plain.code).length !== ROOM.codeLength || hub.rooms.has(plain.code)) throw new Error('sala no válida');
    if ((playing || plain.phase === 'finished') && !match) throw new Error('falta la partida');
    const room = {
      ...hub.blankRoom(plain), ...plain,
      host: host && unpackMember(host),
      players: new Map(players.map((player) => [player.id, unpackMember(player)])),
      match: unpackMatch(match, { needsRound: ['question', 'reveal', 'scoreboard'].includes(plain.phase), over }),
      banned: new Set(banned), bannedNames: new Set(bannedNames), usedQuestionIds: new Set(usedQuestionIds),
      activityAt: ctx.now(), savedAt, lingerMs,
      restart: { at: ctx.now(), until: null, resumesAt: null, due: false },
    };
    if (playing && over && !room.match.round) room.phase = 'countdown';
    if (playing) {
      room.paused = { ...room.paused, reason: RESTART_REASON };
      hub.engine.restorePhase(room);
    }
    return room;
  }

  /**
   * Lo que ha cambiado mientras no había nadie: cuentas borradas y niños (o profes) a los que ya no se deja jugar online.
   * Y el nivel: el guardado es el de cuando entró en la sala, con la versión que se apagó. Si la actualización cambia la curva
   * de niveles (Camino de niveles, docs/NIVELES.md), la insignia de rango saldría con el nivel de antes hasta acabar la partida.
   */
  function applyChanges(room) {
    const { users } = ctx.services;
    for (const member of hub.membersOf(room)) {
      if (member.userId === null || room.closed) continue;
      const user = users.getById(member.userId);
      if (user && Number.isInteger(member.level)) member.level = levelFromXp(user.xp).level;
      if (!user) hub.anonymize(member);
      if ((!user || user.onlinePermission === 'off') && !member.left) hub.leave(room, member, user ? 'not_allowed' : 'left');
    }
  }

  /** Sienta a todos otra vez. Con `over` la sala se va a cerrar: basta con lo que haga falta para cobrar. */
  function seat(room, over) {
    hub.rooms.set(room.code, room);
    for (const member of [...activePlayers(room), ...(room.host ? [room.host] : [])]) {
      if (hub.seats.has(member.key)) {
        if (over) continue;
        throw new Error('asiento repetido');
      }
      hub.seats.set(member.key, { room, member });
      if (isPlaying(room) && member.role === 'player' && !room.duel) ctx.services.presence?.setPlaying(member.userId, { mode: room.mode, code: room.code });
    }
  }

  /** Quita de la memoria una sala a medio recuperar, sin cobrar nada. */
  function drop(room) {
    for (const handle of [...room.timers]) handle.cancel();
    room.closed = true;
    if (hub.rooms.get(room.code) === room) hub.rooms.delete(room.code);
    for (const [key, { room: owner, member }] of hub.seats) {
      if (owner !== room) continue;
      hub.seats.delete(key);
      if (!room.duel) ctx.services.presence?.donePlaying(member.userId, room.code);
    }
  }

  /**
   * Una sala guardada, de vuelta en el hub. Con `over`, solo para terminarla como al cerrar una sala de siempre.
   * @returns {{ room: object, waiting: string[] }} waiting = identidades que estaban dentro
   */
  function revive(row, { over = false } = {}) {
    let room = null;
    try {
      return ctx.tx(() => {
        room = unpack(JSON.parse(row.state), row.savedAt, over);
        const waiting = hub.membersOf(room).filter((member) => member.restart === 'away').map((member) => member.key);
        seat(room, over);
        applyChanges(room);
        if (over) hub.closeRoom(room, 'server_closing');
        return { room, waiting };
      });
    } catch (err) {
      if (room) drop(room);
      throw err;
    }
  }

  function recoverRoom(row, now) {
    const over = row.version !== SAVE_VERSION || now - row.savedAt > MAX_AGE_MS;
    for (const attempt of over ? [true] : [false, true]) { // si no se puede seguir, al menos que termine y se guarde lo jugado
      try {
        return revive(row, { over: attempt });
      } catch (err) {
        ctx.log.error(`online: no se ha podido ${attempt ? 'terminar' : 'recuperar'} una sala guardada:`, err);
      }
    }
    return null;
  }

  /**
   * Recupera lo guardado y lo borra. Se llama una vez, con todo cargado y antes de escuchar. Nunca lanza.
   * @returns {object[]} las filas de los torneos, sin tocar: las recupera y las borra tournaments.recover()
   */
  function recover() {
    if (done) return [];
    done = true;
    let erased = null;
    let rows = [];
    let apart = [];
    try {
      const all = sql.all.all();
      apart = all.filter(isTournament);
      rows = all.filter((row) => !apart.includes(row));
      if (!rows.length) return apart;
      erased = eraseForReal(ctx);
      const now = ctx.now();
      ctx.tx(() => {
        const revived = rows.filter((row) => row.kind === 'room').map((row) => recoverRoom(row, now)).filter(Boolean);
        try {
          hub.controlChanged(); // salas en espera: planetas, dificultades o salas privadas que se hayan apagado, y paquetes borrados
        } catch (err) {
          ctx.log.error('online: no se han podido repasar las salas recuperadas:', err); // se vuelve a mirar al empezar la partida
        }
        for (const row of rows) if (row.kind === 'queue' && row.version === SAVE_VERSION) hub.matchmaking.unpack(row.state, now - MAX_AGE_MS);
        for (const { room, waiting } of revived) {
          if (!room.closed) recovered.push(room);
          else for (const key of waiting) lost.set(key, { code: room.code, reason: room.closedReason });
        }
        for (const row of rows) sql.remove.run(row.id);
      });
      ctx.log.info(`salas online recuperadas: ${recovered.length} de ${rows.filter((row) => row.kind === 'room').length}`);
    } catch (err) {
      // No se ha guardado nada de lo hecho: las filas siguen ahí y la memoria se queda como si no hubiera salas.
      ctx.log.error('online: no se han podido recuperar las salas guardadas:', err);
      for (const room of [...hub.rooms.values()]) drop(room);
      hub.matchmaking.clear();
      lost.clear();
      recovered = [];
      apart = []; // sin sus duelos no se puede seguir: se quedan guardados con lo demás
    } finally {
      erased?.();
    }
    return apart;
  }

  // ───────── esperar a los que vuelven ─────────

  /** El servidor ya escucha: desde ahora corre el tiempo para volver. */
  function serving() {
    const now = ctx.now();
    hub.matchmaking.waitBack(hub.timings.reconnectGraceMs);
    if (lost.size) hub.later(hub.timings.restartClassGraceMs, () => lost.clear());
    for (const room of recovered.splice(0)) {
      if (room.closed || room.duel) continue; // un duelo espera a lo que diga el torneo
      const graceMs = room.mode === 'class' ? hub.timings.restartClassGraceMs : hub.timings.reconnectGraceMs;
      const alone = isPlaying(room) && room.mode !== 'class'; // sigue sola
      room.restart = { at: now, until: now + graceMs, resumesAt: alone ? now + hub.timings.restartWaitMs : null, due: false };
      room.seatsUntil = room.restart.until;
      hub.later(graceMs, () => seatsExpired(room), room);
      if (alone) hub.later(hub.timings.restartWaitMs, () => { if (room.restart) room.restart.due = true; if (returned(room)) hub.broadcastRoom(room); }, room);
      if (room.phase === 'finished') hub.results.linger(room, Math.max(graceMs, room.lingerTimer ? room.lingerTimer.dueAt - now : room.lingerMs ?? 0));
    }
  }

  const allBack = (room) => ![...activePlayers(room), ...(room.host ? [room.host] : [])].some((member) => member.restart === 'away');

  /**
   * ¿Se puede dejar de esperar? Una privada o una batalla en pausa sigue cuando han vuelto todos, o a los 30 s con los que
   * haya (si no hay nadie, con el primero que llegue). Una clase en juego espera siempre al profe.
   * @returns {boolean} si la partida ha seguido (falta avisar a la sala)
   */
  function returned(room) {
    if (!room.restart || room.duel) return false;
    if (!room.paused) {
      if (allBack(room)) room.restart = null;
      return false;
    }
    if (room.mode === 'class' || !activePlayers(room).some((player) => player.connected)) return false;
    return (allBack(room) || room.restart.due) && hub.engine.resume(room);
  }

  /** Se acabó el tiempo para volver. Quien no está sale como siempre; quien volvió y se ha vuelto a caer tiene su propio plazo. */
  function seatsExpired(room) {
    const isMissing = (member) => !member.connected && !member.graceTimer;
    if (room.host && isMissing(room.host)) hub.leave(room, room.host, 'timeout'); // primero: con algo jugado, los alumnos cobran
    if (room.closed) return;
    // No ha vuelto nadie: cuenta lo jugado, en vez de que gane el último al que se le acabe el tiempo.
    if (isPlaying(room) && room.mode !== 'class' && activePlayers(room).every(isMissing)) hub.results.finish(room, 'opponents_left');
    for (const player of activePlayers(room).filter(isMissing)) hub.leave(room, player, 'timeout');
    if (room.closed || !room.restart || room.paused) return;
    room.restart = null;
    hub.broadcastRoom(room);
  }

  /** La sala de esta conexión no se pudo recuperar: se le dice (una vez) que está cerrada. */
  function tellLost(conn) {
    const info = lost.get(conn.key);
    if (!info) return;
    lost.delete(conn.key);
    conn.send({ t: 'room_closed', code: info.code, reason: info.reason });
  }

  return { save, recover, serving, returned, tellLost };
}
