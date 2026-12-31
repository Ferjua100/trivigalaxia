// Clásicos · EL PROFE Y LAS MESAS DE SU CLASE (docs/DIBUJA.md §8). Las ve todas a la vez, sin sentarse, sin ocupar sitio y sin que nadie espere por ello; y manda en ellas.
// No sabe a qué se juega: lo que se puede mandar lo dice el adaptador en `orders`. En cada mensaje se vuelve a mirar que la clase sea suya.
//
//   look(conn, group|null)   empieza (o deja) de verlas: `tb_class_all`, y luego un `tb_class_one` por mesa que cambia, dos por segundo como mucho
//   order(conn, msg)         lo que manda: una mesa (`code`) o todas · eyes(room) quién la está mirando · dealt/changed/gone(room) lo que cuenta el hub · callFor(conn) «Tu mesa»
import { SIGNS } from '../../../shared/clasicos/dibuja/opciones.js';
import { LIMITS, RID, S2C } from '../../../shared/clasicos/online.js';
import { errors } from '../../lib/errors.js';
import { v } from '../../lib/validate.js';
import { tableError } from './errors.js';
import { seated, watching } from './views.js';

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const PHOTO_MS = 500, TABLES_MAX = 20, OWN_MS = 1000;
const ONE = ['halt', 'wipe', 'pencil', 'pause', 'resume', 'bell', 'more', 'close', 'start', 'call', 'kick', 'config'], ALL = ['pause', 'resume', 'bell', 'close', 'start'];

export function createTeacher(hub) {
  const { ctx } = hub, looking = new Map(), photos = new Map(), stopped = new Map(), checked = new Map(), done = new Map();      // done: lo último que ha contestado a cada profe, para no hacerlo dos veces si se repite tras un corte
  /** «¡Mirad al profe!»: también se paran las mesas que se abran después. Caduca sola, como la pausa de cada mesa. */
  const isStopped = (group) => ctx.now() - (stopped.get(group) ?? -Infinity) < hub.timings.stopMaxMs;

  function own(conn, group) {
    const id = v.id(group, 'clase', { field: 'group' });
    if (!conn.userId || !ctx.services.users.getById(conn.userId)?.isTeacher) throw errors.notFound('No encontramos esa clase.');
    ctx.services.groups.requireOwned(conn.userId, id);
    return id;
  }
  const tablesOf = (group) => [...hub.rooms.values()].filter((room) => room.group === group && !room.closed);
  /** El dibujo que le toca a la siguiente mesa de esa clase. null: ya están todos puestos, y se llama por su código. */
  const signFor = (group) => { const used = new Set(tablesOf(group).map((room) => room.sign)); return Object.keys(SIGNS).find((id) => !used.has(id)) ?? null; };
  const eyes = (room) => (room.group && looking.size ? [...looking].filter(([conn, group]) => group === room.group && conn.open && still(conn, group)).map(([conn]) => conn) : []);
  /** ¿Sigue siendo su clase, y él profe? La tinta sale muchas veces por segundo: se mira una vez cada segundo. */
  function still(conn, group) {
    const now = ctx.now();
    if (now - (checked.get(conn) ?? -Infinity) < OWN_MS) return true;
    try { own(conn, group); checked.set(conn, now); return true; } catch { drop(conn); return false; }
  }
  const drop = (conn) => { looking.delete(conn); checked.delete(conn); };

  function photo(room) {
    const { engine } = room, game = hub.gameOf(room), on = room.phase !== 'lobby' && engine, state = on ? engine.t.state : null, seen = on ? engine.view(null) : null, pencils = state ? game.pencils(state) : null;
    return {
      code: room.code, game: room.game, sign: room.sign ?? null, batch: Boolean(room.byTeacher), phase: room.phase === 'playing' ? engine.phase() : room.phase, stopped: Boolean(engine?.t.stopped), config: room.config,
      clock: seen?.clock ?? null, notes: ctx.services.draw.notesOf(room.group, room.gameId ?? ''), missing: room.reserved.filter((id) => ![...room.members.values()].some((m) => m.userId === id && !m.left)), watching: watching(room).map((m) => m.userId).filter((id) => id !== null), enough: Boolean(room.enough),
      people: seated(room).filter((m) => m.userId !== null).map((m) => ({ id: m.id, seat: m.seat, userId: m.userId, name: m.name, avatar: m.avatar, frame: m.frame, connected: m.connected, left: m.left, pencil: pencils?.[m.seat] ?? true })),
      state: state && game.view(state, null, { teacher: true }),
    };
  }
  /** `busy`: está en un torneo de ajedrez, y mientras siga abierto no puede sentarse aquí. */
  function everyone(group) {
    return ctx.services.draw.membersOf(group).map(({ id, name, allowed }) => ({ id, name, allowed, ...(ctx.services.chessTournaments?.seats.has(`u${id}`) && { busy: true }), online: ctx.gateway.isUserOnline(id), table: hub.seats.get(`u${id}`)?.room.group === group ? hub.seats.get(`u${id}`).room.code : null }));
  }
  const all = (group) => ({ t: S2C.classAll, now: ctx.now(), group, stopped: isStopped(group), notes: ctx.services.draw.notesOf(group), tables: tablesOf(group).map(photo), people: everyone(group) });
  function tell(room, table) {
    for (const conn of eyes(room)) {
      try { own(conn, room.group); } catch { drop(conn); continue; }      // ya no es su clase, o ya no es profe
      conn.send({ t: S2C.classOne, now: ctx.now(), group: room.group, code: room.code, table });
    }
  }
  /** Esas personas ya tienen otra mesa: no se les guarda sitio en las de antes. */
  const free = (group, ids) => { for (const room of tablesOf(group)) room.reserved = room.reserved.filter((id) => !ids.includes(id)); };

  function dealt(room) { if (room.group && isStopped(room.group)) { room.classStop = stopped.get(room.group); room.engine.stop(); } }
  /** Va escrito también en cada mesa: si el servidor se actualiza, las que vuelven dicen que la clase está parada. */
  function stopAll(group, at) { if (at === null) stopped.delete(group); else stopped.set(group, at); for (const room of tablesOf(group)) room.classStop = at; }
  const recovered = (room) => { if (room.group && room.classStop) stopped.set(room.group, Math.max(room.classStop, stopped.get(room.group) ?? 0)); };
  const changed = (room) => { if (!photos.has(room) && eyes(room).length) photos.set(room, hub.later(PHOTO_MS, () => { photos.delete(room); if (!room.closed) tell(room, photo(room)); })); };
  const gone = (room) => { if (room.group) { photos.get(room)?.cancel(); photos.delete(room); tell(room, null); } };

  const called = (room) => ({ code: room.code, sign: room.sign ?? null });
  /** «Tu mesa», a esa persona. */
  const ring = (room, id) => { for (const conn of ctx.gateway.connectionsOfUser(id)) if (conn.tables >= hub.gameOf(room).client) conn.send({ t: S2C.called, now: ctx.now(), called: called(room) }); };

  /** La configuración con la que cabe esa gente. Si ya cabe, la misma; si no, la manera que va con cuántos son: a dúo y son tres, todos contra todos. */
  const roomFor = (game, config, n) => { const patch = n > game.seats.max(config) ? game.fits?.(config, n)?.patch : null; return patch ? hub.configWith(game, config, patch) : config; };

  const act = {
    /** `n`: el dibujo que tiene delante. Si ya no se puede anular, se le dice, y no lo paga el siguiente. */
    halt(room, { n = null }) {
      const game = hub.gameOf(room), now = room.phase === 'playing' ? game.haltable(room.engine.t.state) : null;
      if (now === null || (n !== null && n !== now)) return { ok: false, why: 'late' };
      hub.play(room, () => room.engine.command((state, rnd) => game.orders.halt(state, { n }, rnd)));
      return undefined;
    },
    /** «Ir acabando»: la última vuelta, y al acabar ya no hay «¡Otra!» (a dúo no hay vueltas: solo lo segundo). `more`: que jueguen otra. */
    bell: (room) => { if (room.phase !== 'lobby') hub.enough(room, true); if (room.phase === 'playing') hub.play(room, () => room.engine.command((state, rnd) => hub.gameOf(room).orders.bell(state, {}, rnd))); },
    pencil(room, { id, on }) {
      const member = room.members.get(id);
      if (!member || member.seat === null) throw errors.notFound('Esa persona ya no está en la mesa.');
      hub.play(room, () => room.engine.command((state, rnd) => hub.gameOf(room).orders.pencil(state, { seat: member.seat, on: v.boolean(on, 'lápiz', { field: 'on' }) }, rnd)));
    },
    wipe: (room, { sheet }) => { hub.ink.wipe(room, v.string(sheet, 'lámina', { field: 'sheet', max: 8 })); },
    more: (room) => { room.until = null; hub.enough(room, false); },
    pause: (room) => { if (room.phase === 'playing') hub.play(room, () => room.engine.stop()); },
    resume: (room) => { if (room.phase === 'playing') hub.play(room, () => room.engine.go()); },
    close: (room) => hub.stopRoom(room, 'teacher'),
    /** Con la gente que haya: si para equipos no llega, a la manera que va con cuántos son. */
    start(room, msg, by) {
      if (room.phase !== 'lobby') return;
      try { hub.start(room, by); } catch (err) {
        const patch = err.code === 'not_enough_players' && err.details?.patch;
        if (!patch) throw err;
        hub.run(room, () => { room.config = hub.configWith(hub.gameOf(room), room.config, patch); hub.changed(room); });
        hub.start(room, by);
      }
    },
    /** A quien llega tarde, o a quien se cambia de mesa: es la suya desde ahora. Si ya se está jugando, mira y entra en la siguiente. */
    call(room, { user }) {
      const id = v.id(user, 'alumno', { field: 'user' });
      if (!ctx.services.draw.membersOf(room.group).some((m) => m.id === id)) throw errors.notFound('Esa persona ya no está en la clase.');
      const game = hub.gameOf(room), n = new Set([...room.reserved, ...seated(room).filter((m) => !m.left).map((m) => m.userId), id]).size, config = roomFor(game, room.config, n);
      if (n > game.seats.max(config)) throw tableError('room_full', { message: 'En esa mesa ya no cabe nadie más.' });
      free(room.group, [id]);
      room.reserved.push(id);
      room.banned.delete(`u${id}`);      // si le había sacado, cuenta lo último
      if (room.phase === 'lobby' && config !== room.config) hub.run(room, () => { room.config = config; hub.changed(room); });      // si ya juegan, al dar a «¡Otra!» (`willing`)
      ring(room, id);
    },
    /** Fuera de esa mesa, también a mitad: se le paga lo jugado. Para que vuelva hay que ponerle otra vez (`call`). */
    kick(room, { id }) {
      const member = room.members.get(id);
      if (!member || member.left) throw errors.notFound('Esa persona ya no está en la mesa.');
      if (room.byTeacher) room.reserved = room.reserved.filter((one) => one !== member.userId); else room.banned.add(member.key);
      hub.leave(room, member, 'moved');
    },
    /** Tiene que caber también quien aún no ha entrado. */
    config: (room, { patch }, by) => {
      const game = hub.gameOf(room), asked = isObject(patch) ? patch : {}, n = new Set([...room.reserved, ...seated(room).filter((m) => !m.left).map((m) => m.userId)]).size, max = game.seats.max(hub.configWith(game, room.config, asked));
      if (room.phase === 'lobby' && n > max) throw errors.validation(`Así se juega hasta ${max} personas, y en esta mesa hay ${n}.`, { field: Object.keys(asked)[0] ?? 'config' });
      hub.configure(room, asked, by);
    },
  };
  function order(conn, msg) {
    const group = own(conn, msg.group), rid = typeof msg.rid === 'string' && RID.test(msg.rid) ? msg.rid : null, list = done.get(conn.userId) ?? [], past = rid && list.find((one) => one.rid === rid);
    if (past) return past.did;
    const did = manage(conn, group, msg);
    if (rid) done.set(conn.userId, [...list, { rid, did }].slice(-LIMITS.rids));
    return did;
  }
  function manage(conn, group, msg) {
    const what = v.oneOf(msg.do, 'orden', [...ONE, 'open'], { field: 'do' });
    if (what === 'open') return open(conn, group, msg);
    if (msg.code !== undefined && msg.code !== null) {
      const room = hub.rooms.get(msg.code);
      if (!room || room.group !== group) throw tableError('room_not_found', { message: 'Esa mesa ya no está.' });
      return act[what](room, msg, conn.userId) ?? { ok: true };
    }
    if (!ALL.includes(what)) throw errors.validation('Elige una mesa.', { field: 'code' });
    if (what === 'pause') stopAll(group, ctx.now()); else if (what === 'resume' || what === 'close') stopAll(group, null);
    let count = 0;
    for (const room of tablesOf(group)) { try { act[what](room, msg, conn.userId); count += 1; } catch (err) { if (!(err.code === 'not_enough_players' || err.code === 'not_now')) throw err; } }
    return { ok: true, tables: count };
  }
  /** Reparte: mesas con su gente apuntada. A cada cual le llega «Tu mesa», y entra con un toque. */
  function open(conn, group, { config = {}, tables }) {
    hub.assertOn('draw');
    if (ctx.services.draw.playOf(group) === 'never') throw tableError('class_off', { message: 'En esta clase está apagado. Enciéndelo y vuelve a probar.' });
    const list = v.array(tables, 'mesas', { field: 'tables', min: 1, max: TABLES_MAX }), mine = new Set(ctx.services.draw.membersOf(group).map((m) => m.id)), codes = [];
    if (tablesOf(group).length + list.length > TABLES_MAX) throw tableError('tables_full');
    for (const users of list) for (const id of v.array(users, 'alumnos', { field: 'tables', min: 1, max: 12 })) if (!mine.has(id)) throw errors.validation('Alguien ya no está en esta clase.', { field: 'tables' });
    if (new Set(list.flat()).size !== list.flat().length) throw errors.validation('Hay alguien en dos sitios a la vez. Mira las mesas y vuelve a probar.', { field: 'tables' });
    const game = hub.games.draw;
    const merged = hub.configWith(game, game.config.defaults(), config);
    hub.extras.draw.check(hub, { group }, merged, { by: conn.userId });
    hub.assertFits(list.length);
    free(group, list.flat());
    for (const users of list) {
      const room = hub.createTable({ game: 'draw', config: roomFor(game, merged, users.length), byTeacher: true, reserved: users, group, sign: signFor(group) });
      codes.push(room.code);
      for (const id of users) ring(room, id);
      changed(room);
    }
    ctx.services.draw.remember(group, { config: merged, tables: list });
    return { ok: true, codes };
  }
  function callFor(conn) {
    if (!conn.userId || hub.seats.has(conn.key)) return null;
    const room = hub.placeOf(conn.userId);
    return room && conn.tables >= hub.gameOf(room).client ? { called: called(room) } : null;
  }
  return {
    eyes, changed, gone, dealt, recovered, drop, order, callFor, signFor,
    look(conn, group) {
      if (group === null) { drop(conn); hub.send(conn, { t: S2C.classAll, now: ctx.now(), group: null, stopped: false, tables: [], people: [] }); return; }
      const id = own(conn, group);
      looking.set(conn, id);
      hub.send(conn, all(id));
    },
    /** La mesa que pide el profe con su código, si es de la clase que está mirando. */
    roomFor(conn, code) {
      const room = hub.rooms.get(code);
      if (!room?.group || looking.get(conn) !== room.group) return null;
      try { own(conn, room.group); return room; } catch { drop(conn); return null; }      // ya no es su clase
    },
  };
}
