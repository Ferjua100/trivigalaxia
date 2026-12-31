// Modo torneo · EL TORNEO SOBREVIVE A UNA ACTUALIZACIÓN (docs/TORNEO.md §9.1). Se guarda en saved_rooms, con kind 'room' y mode 'tournament' en
// su estado; cada duelo se guarda y se recupera con las salas del Trivial (lib/restart.js), y siempre antes que esto.
//   hub.close()  → save(torneos)    antes que el hub del Trivial: nadie cobra ni sale
//   srv.listen() → recover(filas)   filas: [{ id, version, savedAt, state }], las que ha apartado online.recover(). state es el JSON sin abrir
//                → serving()        el servidor ya escucha: empieza a contar lo que se espera
//                → returned(tour)   ha vuelto alguien: ¿se puede seguir?
// Vuelve en pausa. En clase sigue cuando el profe da a «Seguir»; con amigos, al volver todos o a los 30 s.
import { ROOM } from '../../../shared/constants.js';
import { KINDS, PHASES, TOURNAMENT_MODE, mergeConfig } from '../../../shared/torneo/online.js';
import { eraseForReal } from '../lib/restart.js';
import { codeTaken, sitsElsewhere } from '../lib/shared-seats.js';

/** Se sube si cambia la forma de lo guardado. */
export const SAVE_VERSION = 1;
/** Más tiempo apagado, y el torneo termina: se paga lo jugado y se guarda el informe. */
export const MAX_AGE_MS = 15 * 60_000;
/** De la memoria de este arranque: conexiones, relojes y envíos a medias. */
const LIVE = new Set(['conn', 'timers', 'timer', 'soon', 'peopleSoon', 'pulse', 'moment', 'momentQueue', 'wake', 'watch', 'closed', 'closing', 'savedAt']);

/** JSON con Map y Set dentro. Lo que no se sepa guardar, mejor saberlo que perderlo. */
const freeze = (key, value) => {
  if (LIVE.has(key)) return undefined;
  if (typeof value === 'function') throw new TypeError(`no se sabe guardar «${key}»`);
  if (value instanceof Map) return { $map: [...value] };
  return value instanceof Set ? { $set: [...value] } : value;
};
const thaw = (key, value) => (value && typeof value === 'object' ? (Array.isArray(value.$map) ? new Map(value.$map) : Array.isArray(value.$set) ? new Set(value.$set) : value) : value);

export function createRestart(hub) {
  const { ctx } = hub;
  const sql = {
    insert: ctx.db.prepare("INSERT INTO saved_rooms (kind, version, saved_at, state) VALUES ('room', ?, ?, ?)"),
    remove: ctx.db.prepare('DELETE FROM saved_rooms WHERE id = ?'),
  };
  let recovered = [];
  const running = (tour) => !['lobby', 'finished'].includes(tour.phase);

  // ───────── guardar ─────────

  function pack(tour, now) {
    const left = tour.paused ? tour.paused.left : tour.dueAt === null ? null : Math.max(0, tour.dueAt - now);
    return JSON.stringify({ ...tour, dueAt: null, paused: { by: 'restart', at: tour.paused?.at ?? now, left }, restart: tour.restart }, freeze);
  }
  /** @returns {Set<object>} los guardados; los demás hay que cerrarlos pagando */
  function save(tours) {
    const kept = new Set(), rows = [];
    if (ctx.config.DATA_DIR === ':memory:' || !tours.length) return kept;      // esa base desaparece con el proceso
    const now = ctx.now();
    for (const tour of tours) {
      try {
        // Si desde el arranque no ha vuelto nadie, cuenta la hora del primer guardado: un torneo vacío no vive de reinicio en reinicio.
        rows.push([SAVE_VERSION, tour.savedAt ?? now, pack(tour, now)]);
        kept.add(tour);
      } catch (err) { ctx.log.error(`torneo ${tour.code}: no se ha podido guardar al apagar:`, err); }
    }
    try {
      ctx.tx(() => { for (const row of rows) sql.insert.run(...row); });
    } catch (err) {
      ctx.log.error('torneo: no se han podido guardar los torneos al apagar:', err);
      return new Set();
    }
    if (kept.size) ctx.log.info(`torneos guardados hasta el próximo arranque: ${kept.size}`);
    return kept;
  }

  // ───────── recuperar ─────────

  function unpack(state, savedAt) {
    if (String(state.code).length !== ROOM.codeLength || codeTaken(ctx, state.code)) throw new Error('código no válido');
    if (!KINDS.includes(state.kind) || !PHASES.includes(state.phase) || !(state.people instanceof Map)) throw new Error('lo guardado no es un torneo');
    const { until, ...config } = state.config;
    mergeConfig(state.kind, null, config);                                    // lanza si no vale
    const now = ctx.now(), tour = { ...hub.blank({ code: state.code, kind: state.kind, config: state.config }), ...state, savedAt, activityAt: now, emptyAt: now };
    const expected = [];
    for (const member of [...tour.people.values(), ...(tour.host ? [tour.host] : [])]) {
      if (member.here && !member.left && member.role === 'player') expected.push(member.id);
      Object.assign(member, { conn: null, awayAt: member.here ? now : member.awayAt, here: false });
    }
    if (running(tour)) tour.restart = { back: [], expected: expected.length ? expected : tour.restart?.expected ?? [], resumesAt: null };
    else Object.assign(tour, { restart: null });
    return tour;
  }

  /**
   * Cada duelo, por su estado: si su sala falta, está cerrada o había vuelto acabada, duels.js lo cierra con las luces de la última corrección
   * (§9.1, 2 y 3). El torneo no se cae por un duelo.
   */
  function reconcile(tour) {
    if (!['duels', 'final', 'galaxy'].includes(tour.phase)) return;
    hub.flow.guard(tour, 'recover', () => hub.duels.recover(tour));
    for (const duel of tour.duels) if (!duel.over && hub.flow.roomOf(tour, duel.id)) hub.flow.learnSeats(tour, duel);
    if (tour.duels.some(({ id, over }) => !over && !hub.flow.roomOf(tour, id))) hub.flow.loseDuels(tour);
  }

  function drop(tour) {
    for (const handle of [...tour.timers]) handle.cancel();
    tour.closed = true;
    if (hub.rooms.get(tour.code) === tour) hub.rooms.delete(tour.code);
    for (const [key, seat] of [...hub.seats]) if (seat.room === tour) hub.seats.delete(key);
  }

  function revive(row) {
    let tour = null;
    try {
      if (row.version !== SAVE_VERSION) throw new Error(`es de otra versión (${row.version})`);
      tour = unpack(JSON.parse(row.state, thaw), row.savedAt);
      hub.rooms.set(tour.code, tour);
      const { users, presence } = ctx.services, elsewhere = [];
      for (const member of hub.membersOf(tour)) {
        if (hub.seats.has(member.key)) throw new Error('sitio repetido');
        hub.seats.set(member.key, { room: tour, member });
        if (sitsElsewhere(ctx, member.key, 'tournaments') && ctx.services.online.seatOfKey(member.key)?.room.duel?.t !== tour.code) elsewhere.push(member);
        else if (running(tour) && member.userId) presence?.setPlaying(member.userId, { mode: TOURNAMENT_MODE.id, code: tour.code });
      }
      reconcile(tour);
      for (const member of elsewhere) hub.leave(tour, member, 'left');         // con otra versión de por medio, ha empezado otra cosa
      if (tour.host && !users.getById(tour.host.userId)) { tour.host.forgotten = true; tour.config = { ...tour.config, title: '' }; hub.flow.abandon(tour, 'host_left'); return; }
      for (const person of [...tour.people.values()]) {                       // cuentas borradas, o a las que ya no se deja jugar en línea
        if (person.userId === null || tour.closed) continue;
        const user = users.getById(person.userId);
        if (user && user.onlinePermission !== 'off') continue;
        hub.leave(tour, person, user ? 'not_allowed' : 'left');
        if (!user) hub.anonymize(person);
      }
      if (tour.closed) return;
      if (ctx.now() - row.savedAt > MAX_AGE_MS) { hub.flow.abandon(tour, 'idle'); return; }
      recovered.push(tour);
    } catch (err) {
      ctx.log.warn(`torneo: uno no se recupera: ${err.message}`);
      if (tour && !tour.closed) drop(tour);
    }
  }

  /** Un duelo sin su torneo no puede seguir: se cierra sin pagar y se anota. */
  function closeOrphans() {
    const { online } = ctx.services;
    for (const room of [...online.rooms.values()]) {
      if (!room.duel || hub.rooms.has(room.duel.t)) continue;
      ctx.log.warn(`torneo: el duelo ${room.duel.id} del torneo ${room.duel.t} se ha cerrado: su torneo no se ha podido recuperar`);
      online.closeRoom(room, 'duel_over');
    }
  }

  /** Recupera los torneos guardados y borra sus filas en la misma transacción: llevan nombres. Nunca lanza. */
  function recover(rows) {
    let erased = null;
    try {
      if (rows.length) {
        erased = eraseForReal(ctx);
        ctx.tx(() => { for (const row of rows) { revive(row); sql.remove.run(row.id); } });
        hub.controlChanged();                                                  // quizá ahora está apagado
        if (recovered.length) ctx.log.info(`torneos recuperados: ${recovered.length}`);
      }
      closeOrphans();
    } catch (err) {
      ctx.log.error('torneo: no se han podido recuperar los torneos guardados:', err);
      for (const tour of [...hub.rooms.values()]) drop(tour);
      recovered = [];
      try { closeOrphans(); } catch (again) { ctx.log.error('torneo: quedan duelos sin torneo:', again); }
    } finally {
      erased?.();
    }
  }

  // ───────── esperar a quienes vuelven ─────────

  function serving() {
    const now = ctx.now();
    for (const tour of recovered.splice(0)) {
      if (tour.closed) continue;
      Object.assign(tour, { emptyAt: now, activityAt: now });
      for (const member of hub.membersOf(tour)) if (member.awayAt !== null && !member.here) member.awayAt = now;     // el margen para volver cuenta desde aquí
      if (!running(tour)) { hub.flow.resume(tour); continue; }
      tour.restart.servedAt = now;
      if (tour.kind !== 'friends') continue;
      tour.restart.resumesAt = now + hub.timings.resumeFriendsMs;
      hub.later(hub.timings.resumeFriendsMs, () => returned(tour), tour);
    }
  }

  /** ¿Se sigue? Con amigos, con todos aquí o pasado el rato con quien haya. En clase manda el profe; si no aparece en 3 min, sigue sola. */
  function returned(tour) {
    const { restart } = tour, now = ctx.now();
    if (!restart || tour.paused?.by !== 'restart') return;
    const here = (id) => tour.people.get(id)?.here, back = restart.expected.filter(here), changed = back.length !== restart.back.length;
    restart.back = back;
    if (!hub.peopleOf(tour).some((person) => person.here)) return;
    const waited = restart.servedAt !== undefined ? now - restart.servedAt : 0, all = restart.expected.every((id) => here(id) || tour.people.get(id)?.left);
    const go = tour.kind === 'friends' ? all || (restart.resumesAt !== null && now >= restart.resumesAt) : tour.host.left || (!tour.host.here && waited >= hub.timings.hostGoneMs);
    if (go) { hub.flow.resume(tour); hub.tell(tour); } else if (changed) hub.tellSoon(tour);
  }

  return { save, recover, serving, returned };
}
